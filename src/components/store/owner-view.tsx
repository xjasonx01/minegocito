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

// ---------- Bandeja de pedidos ----------
// Los pedidos llegan cuando un comprador pulsa "Comprar por WhatsApp":
// el navegador del comprador los registra en /api/public/orders y aquí
// el dueño ve qué quería cada comprador, ajusta lo que realmente vendió
// (cantidades, quitar o agregar productos) y al aceptar se descuenta del
// catálogo exactamente esa lista. Descartar no toca el stock.
type OrderItemRow = {
  productId: string
  name: string
  price: number
  /** Precio normal (sin mayorista) guardado en el snapshot; opcional en pedidos viejos */
  regularPrice?: number
  /** Moneda del producto al pedirse; opcional en pedidos viejos */
  currency?: string
  qty: number
}

type OrderRow = {
  id: string
  items: string
  total: number
  buyerName: string | null
  buyerNote: string | null
  status: string
  createdAt: string
}

function parseOrderItems(raw: string): OrderItemRow[] {
  try {
    const arr = JSON.parse(raw) as unknown
    if (!Array.isArray(arr)) return []
    return arr
      .filter(
        (i): i is OrderItemRow =>
          !!i && typeof i === 'object' && typeof (i as OrderItemRow).productId === 'string',
      )
      .map((i) => ({
        productId: i.productId,
        name: typeof i.name === 'string' ? i.name : '',
        price: typeof i.price === 'number' ? i.price : 0,
        regularPrice: typeof i.regularPrice === 'number' ? i.regularPrice : undefined,
        currency: typeof i.currency === 'string' ? i.currency : undefined,
        qty: Math.max(1, Math.round(Number(i.qty) || 1)),
      }))
  } catch {
    return []
  }
}

const ORDER_STATUS_BADGE: Record<string, string> = {
  pendiente: 'bg-amber-500 text-white hover:bg-amber-500',
  concretado: 'bg-emerald-600 text-white hover:bg-emerald-600',
  cancelado: 'bg-muted text-muted-foreground hover:bg-muted',
}

function OrdersCard({
  business, onChanged, toast, t,
}: {
  business: Business
  onChanged: () => Promise<void>
  toast: ReturnType<typeof useToast>['toast']
  t: (key: Parameters<ReturnType<typeof useLang>['t']>[0]) => string
}) {
  const { lang } = useLang()
  const [orders, setOrders] = useState<OrderRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [adjustOrder, setAdjustOrder] = useState<OrderRow | null>(null)

  const load = useCallback(async () => {
    try {
      const d = await api<{ orders: OrderRow[] }>('/api/owner/orders', 'GET')
      setOrders(d.orders)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [])

  // Primer fetch al montar: setState ocurre solo en los callbacks (tras el
  // await), nunca de forma síncrona dentro del efecto. `alive` evita pintar
  // estado si el componente se desmontó antes de la respuesta.
  useEffect(() => {
    let alive = true
    api<{ orders: OrderRow[] }>('/api/owner/orders', 'GET')
      .then((d) => {
        if (alive) {
          setOrders(d.orders)
          setFailed(false)
        }
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [])

  // Descartar: el comprador no concretó, el stock no cambia.
  async function discard(id: string) {
    if (busyId) return
    setBusyId(id)
    try {
      await api(`/api/owner/orders/${id}`, 'PATCH', { action: 'cancelado' })
      toast({ description: t('orderCancelledOk') })
      await load()
    } catch {
      toast({ description: t('errorSaving'), variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const pendingCount = (orders ?? []).filter((o) => o.status === 'pendiente').length

  return (
    <Card className="mt-6">
      <CardContent className="p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <ClipboardList className="h-5 w-5 text-amber-600" /> {t('ordersTitle')}
          {pendingCount > 0 && (
            <Badge className="bg-amber-500 text-white hover:bg-amber-500">{pendingCount}</Badge>
          )}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('ordersHint')}</p>

        <div className="mt-4 space-y-3">
          {failed && (
            <p className="py-4 text-center text-sm text-muted-foreground">{t('ordersLoadError')}</p>
          )}
          {orders && orders.length === 0 && (
            <p className="py-4 text-center text-sm text-muted-foreground">{t('ordersEmpty')}</p>
          )}
          {(orders ?? []).map((o) => {
            const items = parseOrderItems(o.items)
            const when = new Date(o.createdAt).toLocaleString(lang === 'en' ? 'en-US' : 'es-CU', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })
            // Total POR MONEDA: cada producto puede venderse en la suya
            // (los pedidos viejos sin moneda caen a la del negocio)
            const totals: Record<string, number> = {}
            for (const i of items) {
              const cur = i.currency || business.currency
              totals[cur] = (totals[cur] ?? 0) + i.price * i.qty
            }
            const statusLabel =
              o.status === 'concretado'
                ? t('orderStatusDone')
                : o.status === 'cancelado'
                  ? t('orderStatusCancelled')
                  : t('orderStatusPending')
            return (
              <div key={o.id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge className={ORDER_STATUS_BADGE[o.status] ?? ORDER_STATUS_BADGE.cancelado}>
                      {statusLabel}
                    </Badge>
                    <span className="text-xs text-muted-foreground">{when}</span>
                  </div>
                  <span className="text-sm font-bold text-amber-600">
                    {formatTotalsByCurrency(totals) || formatPrice(o.total, business.currency)}
                  </span>
                </div>
                <ul className="mt-2 space-y-1">
                  {items.map((i) => (
                    <li key={i.productId} className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate">
                        {i.qty} × {i.name || t('products')}
                      </span>
                      <span className="shrink-0 text-muted-foreground">
                        {formatPrice(i.price * i.qty, i.currency || business.currency)}
                      </span>
                    </li>
                  ))}
                </ul>
                {(o.buyerName || o.buyerNote) && (
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {o.buyerName && (
                      <span>
                        {t('orderBuyer')}: {o.buyerName}
                        {o.buyerNote ? '. ' : ''}
                      </span>
                    )}
                    {o.buyerNote && (
                      <span>
                        {t('orderNoteLabel')}: {o.buyerNote}
                      </span>
                    )}
                  </p>
                )}
                {o.status === 'pendiente' && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      className="bg-emerald-600 text-white hover:bg-emerald-700"
                      disabled={!!busyId}
                      onClick={() => setAdjustOrder(o)}
                    >
                      <Check className="mr-1.5 h-4 w-4" /> {t('orderMarkDone')}
                    </Button>
                    <Button size="sm" variant="outline" disabled={!!busyId} onClick={() => void discard(o.id)}>
                      <X className="mr-1.5 h-4 w-4" /> {t('orderMarkCancelled')}
                    </Button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </CardContent>

      {/* Diálogo para concretar: ajusta lo que realmente se vendió antes de
          descontar el stock del catálogo */}
      {adjustOrder && (
        <ConfirmOrderDialog
          order={adjustOrder}
          business={business}
          onClose={() => setAdjustOrder(null)}
          onDone={async () => {
            setAdjustOrder(null)
            await load()
            // Concretar descuenta stock: sincroniza el catálogo y las fichas públicas.
            await onChanged()
          }}
          toast={toast}
          t={t}
        />
      )}
    </Card>
  )
}

// ---------- Diálogo: concretar pedido ajustando el stock ----------
// Muestra los productos que el comprador pidió (snapshot del pedido) y deja
// al dueño ajustar lo que realmente vendió: sumar o restar cantidades, quitar
// filas y agregar otros productos del catálogo. Al aceptar se envía la lista
// final al servidor, que la valida y descuenta exactamente ese stock.
type AdjustItem = OrderItemRow & { /** Cantidad que el comprador pidió originalmente */ requested: number }

function ConfirmOrderDialog({
  order, business, onClose, onDone, toast, t,
}: {
  order: OrderRow
  business: Business
  onClose: () => void
  onDone: () => Promise<void>
  toast: ReturnType<typeof useToast>['toast']
  t: (key: Parameters<ReturnType<typeof useLang>['t']>[0]) => string
}) {
  const [busy, setBusy] = useState(false)
  const [addId, setAddId] = useState('')
  const [items, setItems] = useState<AdjustItem[]>(() =>
    parseOrderItems(order.items).map((i) => ({
      ...i,
      // Nombre de respaldo por si el producto ya no está en el catálogo
      name: i.name || business.products.find((p) => p.id === i.productId)?.name || t('products'),
      requested: i.qty,
    })),
  )

  const byId = useMemo(() => new Map(business.products.map((p) => [p.id, p])), [business.products])

  // Precio unitario y moneda vigentes de una fila: si el producto sigue en el
  // catálogo se recalcula con la regla mayorista según la cantidad ajustada
  // (igual que hará el servidor al aceptar); si no, se respeta el snapshot.
  function rowPrice(item: AdjustItem): { unit: number; cur: string; applied: boolean } {
    const product = byId.get(item.productId)
    if (!product) return { unit: item.price, cur: item.currency || business.currency, applied: false }
    return {
      unit: unitPriceFor(product, item.qty),
      cur: product.currency || item.currency || business.currency,
      applied: isWholesaleApplied(product, item.qty),
    }
  }

  // Tope por producto según el stock actual (único = 1). Para productos ya
  // pedidos el tope nunca baja de la cantidad pedida: aunque el stock actual
  // sea menor, el dueño puede tener unidades apartadas para ese comprador.
  function capFor(item: AdjustItem): number {
    const stock = byId.get(item.productId)?.stock
    if (stock == null) return Math.max(1, item.qty)
    return Math.max(stock, item.qty)
  }

  // Sumar o restar unidades de lo que realmente se vendió
  function setQty(productId: string, qty: number) {
    setItems((prev) =>
      prev.map((i) =>
        i.productId === productId
          ? { ...i, qty: Math.min(Math.max(1, Math.round(qty)), capFor(i)) }
          : i,
      ),
    )
  }

  // Quitar un producto del pedido: no se descontará de stock
  function removeItem(productId: string) {
    setItems((prev) => prev.filter((i) => i.productId !== productId))
  }

  // Agregar al pedido otro producto del catálogo (empieza en 1 unidad)
  function addProduct(productId: string) {
    const product = byId.get(productId)
    if (!product || product.stock === 0) return
    setAddId('')
    setItems((prev) => {
      if (prev.some((i) => i.productId === productId)) return prev
      return [
        ...prev,
        {
          productId,
          name: product.name,
          price: product.price,
          regularPrice: product.price,
          currency: product.currency || business.currency,
          qty: 1,
          requested: 0,
        },
      ]
    })
  }

  // Total POR MONEDA con el precio unitario vigente (mayorista si la
  // cantidad ajustada alcanza el umbral)
  const totals: Record<string, number> = {}
  for (const i of items) {
    const { unit, cur } = rowPrice(i)
    totals[cur] = (totals[cur] ?? 0) + unit * i.qty
  }

  // Productos agregables: activos, con stock y que aún no estén en la lista
  const addable = business.products.filter(
    (p) => p.active && p.stock !== 0 && !items.some((i) => i.productId === p.id),
  )

  async function accept() {
    if (busy || items.length === 0) return
    setBusy(true)
    try {
      await api(`/api/owner/orders/${order.id}`, 'PATCH', {
        action: 'concretado',
        items: items.map((i) => ({ productId: i.productId, qty: i.qty })),
      })
      toast({ description: t('orderDoneOk') })
      await onDone()
    } catch {
      toast({ description: t('errorSaving'), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('orderAdjustTitle')}</DialogTitle>
          <DialogDescription>{t('orderAdjustDesc')}</DialogDescription>
        </DialogHeader>

        {items.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">{t('orderAdjustEmpty')}</p>
        ) : (
          <ul className="space-y-2">
            {items.map((i) => {
              const cap = capFor(i)
              const stock = byId.get(i.productId)?.stock
              const { unit, cur, applied } = rowPrice(i)
              const baseUnit = byId.get(i.productId)?.price ?? i.regularPrice ?? i.price
              return (
                <li key={i.productId} className="rounded-lg border p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold leading-snug">{i.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {/* Precio vigente: mayorista tacha el normal según la cantidad */}
                        {applied && (
                          <>
                            <s className="mr-1">{formatPrice(baseUnit, cur)}</s>
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              {formatPrice(unit, cur)}
                            </span>
                          </>
                        )}
                        {!applied && formatPrice(unit, cur)}
                        {i.requested > 0 && i.requested !== i.qty && <> · {t('orderRequested')}: {i.requested}</>}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => removeItem(i.productId)}
                      aria-label={`${t('cartRemove')}: ${i.name}`}
                      title={t('cartRemove')}
                      disabled={busy}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => setQty(i.productId, i.qty - 1)}
                        disabled={busy || i.qty <= 1}
                        aria-label={t('cartDecrease')}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </Button>
                      <span className="w-8 text-center text-sm font-bold">{i.qty}</span>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => setQty(i.productId, i.qty + 1)}
                        disabled={busy || i.qty >= cap}
                        aria-label={i.qty >= cap ? t('stockMaxReached') : t('cartIncrease')}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <span className="text-sm font-bold text-amber-600">{formatPrice(unit * i.qty, cur)}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {stock == null ? t('stockUniqueHint') : `${t('stockAvailableLabel')}: ${stock}`}
                  </p>
                </li>
              )
            })}
          </ul>
        )}

        {/* Agregar al pedido otros productos del catálogo */}
        {addable.length > 0 && (
          <div className="space-y-1.5">
            <Label>{t('addProduct')}</Label>
            <Select value={addId} onValueChange={(v) => addProduct(v)} disabled={busy}>
              <SelectTrigger aria-label={t('orderAddProductPh')}>
                <SelectValue placeholder={t('orderAddProductPh')} />
              </SelectTrigger>
              <SelectContent className="max-h-64">
                {addable.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} · {formatPrice(p.price, p.currency || business.currency)}
                    {p.stock != null ? ` · ${t('stockAvailableLabel')}: ${p.stock}` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Total de la lista que se descontará (por moneda) */}
        <div className="flex items-center justify-between text-base font-bold">
          <span>{t('cartTotal')}</span>
          <span className="text-amber-600">{formatTotalsByCurrency(totals)}</span>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {t('cancel')}
          </Button>
          <Button
            type="button"
            className="bg-emerald-600 text-white hover:bg-emerald-700"
            disabled={busy || items.length === 0}
            onClick={() => void accept()}
          >
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
            {t('orderAdjustAccept')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
