'use client'

// Panel del dueño de negocio: con las credenciales que entrega el
// desarrollador, el dueño crea su negocio (nombre, ubicación, contactos,
// horarios, portada) y administra su catálogo de productos.

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Check, ClipboardList, ExternalLink, Loader2, Lock, MapPin, Minus, Package, Pencil, Plus,
  Settings2, Store, Trash2, X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/hooks/use-toast'
import { useLang } from '@/lib/lang-context'
import { ImageUpload } from '@/components/store/image-upload'
import { MapPreview } from '@/components/store/map-preview'
import { PasswordInput } from '@/components/store/password-input'
import { parseLatLng } from '@/components/store/maps'
import { navigate } from '@/components/store/ui-bits'
import { isWholesaleApplied, unitPriceFor } from '@/lib/pricing'
import { fillTemplate, formatPrice, formatTotalsByCurrency, pick, type Business, type Category, type Product, type Province } from '@/components/store/types'

// ---------- cliente API ----------
async function api<T = Record<string, unknown>>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) throw new Error(String(json.error || `http_${res.status}`))
  return json as T
}

type OwnerMeData = {
  owner: { email: string; name: string | null }
  business: Business | null
  categories: Category[]
  provinces: Province[]
}

export function OwnerView({ onDataChanged }: { onDataChanged?: () => void | Promise<void> }) {
  const { t } = useLang()
  const { toast } = useToast()
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [data, setData] = useState<OwnerMeData | null>(null)

  const reload = useCallback(async () => {
    try {
      const d = await api<OwnerMeData>('/api/owner/me', 'GET')
      setData(d)
      setAuthed(true)
    } catch {
      setAuthed(false)
      return
    }
    // Mantén sincronizados el inicio, el listado y las fichas públicas con
    // los cambios que hace el dueño (crear/editar negocio, productos, etc.).
    try {
      await onDataChanged?.()
    } catch {
      // Si la recarga pública falla, se volverá a intentar al cambiar de vista.
    }
  }, [onDataChanged])

  useEffect(() => {
    void reload()
  }, [reload])

  async function doLogout() {
    try {
      await api('/api/auth/owner/logout', 'POST')
    } finally {
      setAuthed(false)
      setData(null)
    }
  }

  if (authed === null) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
      </div>
    )
  }

  if (!authed) {
    return (
      <OwnerLogin
        onOk={async () => {
          setAuthed(true)
          await reload()
        }}
        toast={toast}
        t={t}
      />
    )
  }

  if (!data) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
      </div>
    )
  }

  return (
    <OwnerDashboard
      data={data}
      reload={reload}
      onLogout={doLogout}
      toast={toast}
      t={t}
    />
  )
}

// ---------- Acceso ----------
function OwnerLogin({
  onOk,
  toast,
  t,
}: {
  onOk: () => Promise<void>
  toast: ReturnType<typeof useToast>['toast']
  t: (key: Parameters<ReturnType<typeof useLang>['t']>[0]) => string
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await api('/api/auth/owner/login', 'POST', { email, password })
      await onOk()
    } catch {
      toast({ description: t('invalidCredentials'), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <Card className="w-full max-w-sm">
        <CardContent className="p-6">
          <h1 className="flex items-center gap-2 text-lg font-bold">
            <Store className="h-5 w-5 text-amber-600" /> {t('ownerPanel')}
          </h1>
          <form className="mt-4 space-y-3" onSubmit={submit}>
            <div className="space-y-1.5">
              <Label htmlFor="owner-email">{t('email')}</Label>
              <Input id="owner-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="owner-pass">{t('password')}</Label>
              <PasswordInput id="owner-pass" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <Button type="submit" className="w-full bg-amber-600 hover:bg-amber-700" disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {t('signIn')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

// ---------- Panel principal ----------
function OwnerDashboard({
  data, reload, onLogout, toast, t,
}: {
  data: OwnerMeData
  reload: () => Promise<void>
  onLogout: () => Promise<void>
  toast: ReturnType<typeof useToast>['toast']
  t: (key: Parameters<ReturnType<typeof useLang>['t']>[0]) => string
}) {
  const [deleteProduct, setDeleteProduct] = useState<Product | null>(null)
  const [productDialog, setProductDialog] = useState<{ open: boolean; editing: Product | null }>({ open: false, editing: null })

  const business = data.business

  async function confirmDeleteProduct() {
    if (!deleteProduct) return
    try {
      await api(`/api/owner/products/${deleteProduct.id}`, 'DELETE')
      toast({ description: t('deletedOk') })
      setDeleteProduct(null)
      await reload()
    } catch {
      toast({ description: t('errorSaving'), variant: 'destructive' })
      setDeleteProduct(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Store className="h-6 w-6 text-amber-600" /> {t('ownerPanel')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('ownerGreeting')}, {data.owner.name || data.owner.email}
          </p>
        </div>
        <div className="flex gap-2">
          {business && (
            <Button variant="outline" onClick={() => navigate({ view: 'business', slug: business.slug })}>
              <ExternalLink className="mr-2 h-4 w-4" /> {t('ownerViewBusiness')}
            </Button>
          )}
          <Button variant="destructive" onClick={() => void onLogout()}>
            {t('ownerLogout')}
          </Button>
        </div>
      </div>

      {!business ? (
        <>
          <Card className="mt-6 border-amber-200 bg-amber-50/60 dark:border-amber-900/50 dark:bg-amber-950/30">
            <CardContent className="flex items-start gap-3 p-5">
              <Store className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <p className="text-sm leading-relaxed">{t('ownerNoBusiness')}</p>
            </CardContent>
          </Card>
          <BusinessForm
            categories={data.categories}
            provinces={data.provinces}
            onSaved={async () => {
              toast({ description: t('ownerCreated') })
              await reload()
            }}
            toast={toast}
            t={t}
          />
        </>
      ) : (
        <>
          {/* Estado del negocio */}
          <Card className="mt-6">
            <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-lg font-bold">{business.name}</h2>
                  {business.active ? (
                    <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">{t('ownerVisible')}</Badge>
                  ) : (
                    <Badge variant="secondary">OFF</Badge>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {pick('es', business.category.name, business.category.nameEn)} · {pick('es', business.municipality.name, business.municipality.nameEn)}, {pick('es', business.municipality.province.name, business.municipality.province.nameEn)} · /negocio/{business.slug}
                </p>
              </div>
              <label className="flex shrink-0 items-center gap-2 text-sm font-medium">
                <Switch
                  checked={business.active}
                  onCheckedChange={async (v) => {
                    try {
                      await api('/api/owner/business', 'PUT', { active: v })
                      toast({ description: t('savedOk') })
                      await reload()
                    } catch {
                      toast({ description: t('errorSaving'), variant: 'destructive' })
                    }
                  }}
                />
                {t('ownerVisible')}
              </label>
            </CardContent>
          </Card>

          {/* Bandeja de pedidos: los compradores que pulsan "Comprar por WhatsApp" */}
          <OrdersCard business={business} onChanged={reload} toast={toast} t={t} />

          {/* Formulario de edición */}
          <BusinessForm
            key={business.id + String(business.updatedAt)}
            business={business}
            categories={data.categories}
            provinces={data.provinces}
            onSaved={async () => {
              toast({ description: t('ownerSaved') })
              await reload()
            }}
            toast={toast}
            t={t}
          />

          {/* Catálogo */}
          <Card className="mt-6">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-bold">
                  <Package className="h-5 w-5 text-amber-600" /> {t('ownerProducts')}
                </h2>
                <Button size="sm" className="bg-amber-600 hover:bg-amber-700" onClick={() => setProductDialog({ open: true, editing: null })}>
                  <Plus className="mr-1.5 h-4 w-4" /> {t('addProduct')}
                </Button>
              </div>
              <div className="mt-4 space-y-2">
                {business.products.length === 0 && (
                  <p className="py-6 text-center text-sm text-muted-foreground">{t('productsEmpty')}</p>
                )}
                {business.products.map((p) => (
                  <div key={p.id} className="flex items-center gap-3 rounded-lg border p-3">
                    <div className="h-12 w-16 shrink-0 overflow-hidden rounded-md bg-muted">
                      {p.imageUrl && <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{p.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatPrice(p.price, p.currency || business.currency)} ·{' '}
                        {p.stock == null
                          ? t('stockUnique')
                          : p.stock === 0
                            ? t('stockSoldOut')
                            : `${t('stockAvailableLabel')}: ${p.stock}`}
                      </p>
                    </div>
                    {p.wholesaleQty != null && p.wholesalePrice != null && (
                      <Badge variant="outline" className="shrink-0 border-emerald-600 text-emerald-700 dark:text-emerald-400">
                        {fillTemplate(t('wholesaleTierHint'), {
                          qty: p.wholesaleQty,
                          price: formatPrice(p.wholesalePrice, p.currency || business.currency),
                        })}
                      </Badge>
                    )}
                    {!p.active && <Badge variant="secondary">OFF</Badge>}
                    <Button variant="outline" size="sm" onClick={() => setProductDialog({ open: true, editing: p })} aria-label={t('edit')}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" size="sm" className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400" onClick={() => setDeleteProduct(p)} aria-label={t('delete')}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* Cuenta */}
      <AccountCard toast={toast} t={t} />

      {/* Diálogo de producto */}
      {productDialog.open && (
        <ProductFormDialog
          product={productDialog.editing}
          defaultCurrency={business?.currency ?? 'CUP'}
          onClose={() => setProductDialog({ open: false, editing: null })}
          onSaved={async () => {
            setProductDialog({ open: false, editing: null })
            toast({ description: t('savedOk') })
            await reload()
          }}
          toast={toast}
          t={t}
        />
      )}

      {/* Confirmación de borrado */}
      <AlertDialog open={!!deleteProduct} onOpenChange={(o) => !o && setDeleteProduct(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{deleteProduct?.name}</AlertDialogTitle>
            <AlertDialogDescription>{t('confirmDelete')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={confirmDeleteProduct}>
              {t('delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

