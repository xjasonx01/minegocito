'use client'

// Panel privado del desarrollador. No aparece en ningún menú del sitio:
// solo se abre entrando manualmente a /#/desarrollador.
// Aquí el desarrollador ve las solicitudes de negocios, crea las cuentas de
// acceso para los dueños ("dar acceso"), gestiona los negocios y los ajustes.

import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeft, Building2, Check, Copy, Crown, Eye, Flag, KeyRound, Loader2, Lock, MapPin,
  MessageCircle, MessageSquarePlus, Package, Phone, RotateCcw, Settings, Shield, ShieldAlert,
  Store, Trash2, TrendingUp, UserRound, UserRoundPlus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/hooks/use-toast'
import { useLang } from '@/lib/lang-context'
import { PasswordInput } from '@/components/store/password-input'
import { navigate } from '@/components/store/ui-bits'
import { fillTemplate, pick, type AdminData } from '@/components/store/types'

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

type OwnerRow = {
  id: string
  email: string
  name: string | null
  active: boolean
  businessId: string | null
  businessName: string | null
  businessSlug: string | null
  createdAt: string
}

// Solicitud «Olvidé mi contraseña» tal y como llega del panel del
// desarrollador (con la cuenta del dueño y su negocio incrustados).
type ResetRow = {
  id: string
  email: string
  status: string
  createdAt: string
  resolvedAt: string | null
  ownerId: string | null
  ownerName: string | null
  ownerActive: boolean | null
  businessName: string | null
  businessSlug: string | null
}

type Tab = 'resumen' | 'solicitudes' | 'reportes' | 'negocios' | 'duenos' | 'contrasenas' | 'ajustes'

export function DevView() {
  const { t } = useLang()
  const { toast } = useToast()
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [email, setEmail] = useState('')
  const [data, setData] = useState<AdminData | null>(null)
  const [owners, setOwners] = useState<OwnerRow[]>([])
  const [resets, setResets] = useState<ResetRow[]>([])
  const [tab, setTab] = useState<Tab>('resumen')
  const [ownerDialog, setOwnerDialog] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'business' | 'message' | 'owner' | 'report'; id: string; name: string } | null>(null)
  // Reset de contraseña pendiente: desde la bandeja de solicitudes o directo
  // desde la pestaña de dueños.
  const [resetTarget, setResetTarget] = useState<{ kind: 'request'; row: ResetRow } | { kind: 'owner'; owner: OwnerRow } | null>(null)

  const reload = useCallback(async () => {
    try {
      const [d, o, r] = await Promise.all([
        api<AdminData>('/api/admin/data', 'GET'),
        api<{ owners: OwnerRow[] }>('/api/admin/owners', 'GET'),
        api<{ resets: ResetRow[] }>('/api/admin/password-resets', 'GET'),
      ])
      setData(d)
      setOwners(o.owners)
      setResets(r.resets)
      setAuthed(true)
    } catch {
      setAuthed(false)
    }
  }, [])

  useEffect(() => {
    void (async () => {
      await reload()
    })()
  }, [reload])

  async function confirmDelete() {
    if (!deleteTarget) return
    const { kind, id } = deleteTarget
    try {
      if (kind === 'business') await api(`/api/admin/businesses/${id}`, 'DELETE')
      if (kind === 'message') await api(`/api/admin/messages/${id}`, 'DELETE')
      if (kind === 'owner') await api(`/api/admin/owners/${id}`, 'DELETE')
      if (kind === 'report') await api(`/api/admin/reports/${id}`, 'DELETE')
      toast({ description: t('deletedOk') })
      setDeleteTarget(null)
      await reload()
    } catch {
      toast({ description: t('errorSaving'), variant: 'destructive' })
      setDeleteTarget(null)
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
      <DevLogin
        onOk={async (e) => {
          setAuthed(true)
          setEmail(e)
          await reload()
        }}
      />
    )
  }

  const messages = data?.messages || []
  const joinRequests = messages.filter((m) => m.kind === 'join')
  const unreadJoin = joinRequests.filter((m) => !m.read).length
  const reports = data?.reports || []
  const pendingReports = reports.filter((r) => r.status === 'pendiente').length
  const pendingResets = resets.filter((r) => r.status === 'pendiente').length

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Shield className="h-6 w-6 text-amber-600" /> {t('devPanel')}
          </h1>
          <p className="text-sm text-muted-foreground">{email}</p>
        </div>
        <Button variant="outline" onClick={() => navigate({ view: 'home' })}>
          <ArrowLeft className="mr-2 h-4 w-4" /> {t('back')}
        </Button>
      </div>

      {/* Pestañas */}
      <div className="mt-4 flex flex-wrap gap-2">
        {(
          [
            ['resumen', t('summary'), TrendingUp],
            ['solicitudes', t('messagesTab'), MessageSquarePlus],
            ['reportes', t('reportsTab'), ShieldAlert],
            ['negocios', t('businessesTab'), Building2],
            ['duenos', t('ownersTab'), UserRound],
            ['contrasenas', t('resetsTab'), KeyRound],
            ['ajustes', t('settingsTab'), Settings],
          ] as [Tab, string, React.ComponentType<{ className?: string }>][]
        ).map(([key, label, Icon]) => (
          <Button key={key} variant={tab === key ? 'default' : 'outline'} size="sm" className={tab === key ? 'bg-amber-600 hover:bg-amber-700' : ''} onClick={() => setTab(key)}>
            <Icon className="mr-1.5 h-4 w-4" /> {label}
            {key === 'solicitudes' && unreadJoin > 0 && (
              <Badge className="ml-1.5 bg-red-600 text-white hover:bg-red-600">{unreadJoin}</Badge>
            )}
            {key === 'reportes' && pendingReports > 0 && (
              <Badge className="ml-1.5 bg-red-600 text-white hover:bg-red-600">{pendingReports}</Badge>
            )}
            {key === 'contrasenas' && pendingResets > 0 && (
              <Badge className="ml-1.5 bg-red-600 text-white hover:bg-red-600">{pendingResets}</Badge>
            )}
          </Button>
        ))}
      </div>

      {/* Contenido */}
      {tab === 'resumen' && data && (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {[
            { label: t('totalBusinesses'), value: data.businesses.length, Icon: Building2 },
            { label: t('totalProducts'), value: data.businesses.reduce((acc, b) => acc + b.products.length, 0), Icon: Package },
            { label: t('totalOwners'), value: owners.length, Icon: KeyRound },
            { label: t('totalMessages'), value: messages.length, sub: unreadJoin > 0 ? `${unreadJoin} ${t('unread')}` : undefined, Icon: MessageSquarePlus },
            { label: t('totalReports'), value: pendingReports, sub: pendingReports > 0 ? t('reportActionNeeded') : undefined, Icon: Flag },
            { label: t('totalCategories'), value: data.categories.length, Icon: MapPin },
          ].map(({ label, value, sub, Icon }) => (
            <Card key={label}>
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-950/60">
                  <Icon className="h-5 w-5 text-amber-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{value}</p>
                  <p className="text-xs text-muted-foreground">
                    {label}
                    {sub ? ` · ${sub}` : ''}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {tab === 'solicitudes' && data && (
        <MessagesTab
          data={data}
          onReload={reload}
          onDelete={(id, name) => setDeleteTarget({ kind: 'message', id, name })}
        />
      )}

      {tab === 'reportes' && data && (
        <ReportsTab
          data={data}
          onReload={reload}
          onDeleteReport={(id, name) => setDeleteTarget({ kind: 'report', id, name })}
          onDeleteBusiness={(b) => setDeleteTarget({ kind: 'business', id: b.id, name: b.name })}
          toast={toast}
        />
      )}

      {tab === 'negocios' && data && (
        <BusinessesTab
          data={data}
          onDelete={(b) => setDeleteTarget({ kind: 'business', id: b.id, name: b.name })}
          onReload={reload}
          toast={toast}
        />
      )}

      {tab === 'duenos' && (
        <OwnersTab
          owners={owners}
          onNew={() => setOwnerDialog(true)}
          onReload={reload}
          onDelete={(o) => setDeleteTarget({ kind: 'owner', id: o.id, name: o.email })}
          onReset={(o) => setResetTarget({ kind: 'owner', owner: o })}
          toast={toast}
        />
      )}

      {tab === 'contrasenas' && (
        <ResetsTab
          resets={resets}
          onReset={(row) => setResetTarget({ kind: 'request', row })}
          onReload={reload}
          toast={toast}
        />
      )}

      {tab === 'ajustes' && data && <SettingsTab data={data} onReload={reload} />}

      {/* Diálogo: crear acceso de dueño */}
      {ownerDialog && (
        <OwnerDialog
          onClose={() => setOwnerDialog(false)}
          onSaved={async () => {
            setOwnerDialog(false)
            await reload()
          }}
        />
      )}

      {/* Diálogo: resetear la contraseña de un dueño (por solicitud o directo) */}
      {resetTarget && (
        <ResetDialog
          target={resetTarget}
          onClose={() => setResetTarget(null)}
          onDone={async () => {
            setResetTarget(null)
            await reload()
          }}
          toast={toast}
        />
      )}

      {/* Confirmación de borrado */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{deleteTarget?.name}</AlertDialogTitle>
            <AlertDialogDescription>{t('confirmDelete')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={confirmDelete}>
              {t('delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ---------- Acceso ----------
function DevLogin({ onOk }: { onOk: (email: string) => Promise<void> }) {
  const { t } = useLang()
  const { toast } = useToast()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      const r = await api<{ ok: true; email: string }>('/api/auth/login', 'POST', { email, password })
      await onOk(r.email)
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
            <Shield className="h-5 w-5 text-amber-600" /> {t('devLogin')}
          </h1>
          <form className="mt-4 space-y-3" onSubmit={submit}>
            <div className="space-y-1.5">
              <Label htmlFor="dev-email">{t('email')}</Label>
              <Input id="dev-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dev-pass">{t('password')}</Label>
              <PasswordInput id="dev-pass" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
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

// ---------- Solicitudes y mensajes ----------
function MessagesTab({
  data, onReload, onDelete,
}: {
  data: AdminData
  onReload: () => Promise<void>
  onDelete: (id: string, name: string) => void
}) {
  const { t } = useLang()
  const { toast } = useToast()
  const [filter, setFilter] = useState<'all' | 'join' | 'general'>('all')
  const messages = data.messages.filter((m) => filter === 'all' || m.kind === filter)

  async function markRead(id: string) {
    try {
      await api(`/api/admin/messages/${id}`, 'PUT', { read: true })
      await onReload()
    } catch {
      toast({ description: t('errorSaving'), variant: 'destructive' })
    }
  }

  return (
    <div className="mt-6">
      <div className="mb-3 flex flex-wrap gap-2">
        {(
          [
            ['all', t('messagesTab')],
            ['join', t('publishCta')],
            ['general', t('contactTitle')],
          ] as ['all' | 'join' | 'general', string][]
        ).map(([key, label]) => (
          <Button key={key} variant={filter === key ? 'default' : 'outline'} size="sm" className={filter === key ? 'bg-amber-600 hover:bg-amber-700' : ''} onClick={() => setFilter(key)}>
            {label}
          </Button>
        ))}
      </div>
      <div className="max-h-[36rem] space-y-3 overflow-y-auto rounded-lg pr-1">
        {messages.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{t('noMessages')}</p>}
        {messages.map((m) => (
          <Card key={m.id} className={m.read ? '' : 'border-amber-300 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/30'}>
            <CardContent className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                {!m.read && <Badge className="bg-red-600 text-white hover:bg-red-600">{t('unread')}</Badge>}
                {m.kind === 'join' && (
                  <Badge className="bg-amber-500 text-white hover:bg-amber-500">
                    <MessageSquarePlus className="mr-1 h-3 w-3" /> {t('publishCta')}
                  </Badge>
                )}
                <h3 className="font-semibold">{m.name}</h3>
                <span className="text-sm text-muted-foreground">· {m.contact}</span>
                {m.kind === 'join' && m.phone && (
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                    <Phone className="h-3.5 w-3.5" /> {m.phone}
                  </span>
                )}
                {m.kind === 'join' && !m.phone && (
                  <span className="text-xs text-muted-foreground">· {t('noPhoneSaved')}</span>
                )}
                <span className="text-xs text-muted-foreground">
                  {new Date(m.createdAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{m.message}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {!m.read && (
                  <Button variant="outline" size="sm" onClick={() => void markRead(m.id)}>
                    {t('markRead')}
                  </Button>
                )}
                {/* Aviso al aspirante: abre WhatsApp con el número que dejó en
                    su solicitud y un mensaje pre-escrito para decirle que ya
                    puede entrar al panel y crear su negocio. */}
                {m.kind === 'join' && m.phone && (
                  <Button
                    asChild
                    size="sm"
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <a
                      href={`https://wa.me/${m.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                        fillTemplate(t('notifyPanelReadyText'), { name: m.name }),
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageCircle className="mr-1.5 h-4 w-4" /> {t('notifyPanelReady')}
                    </a>
                  </Button>
                )}
                <Button variant="outline" size="sm" className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400" onClick={() => onDelete(m.id, m.name)}>
                  <Trash2 className="mr-1.5 h-4 w-4" /> {t('delete')}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

// ---------- Reportes de estafa ----------
// El desarrollador evalúa cada reporte: puede revisar el negocio en su
// ficha, descartar el reporte (marcarlo revisado) o eliminar el negocio
// reportado junto con sus productos y sus reportes (en cascada).
function ReportsTab({
  data, onReload, onDeleteReport, onDeleteBusiness, toast,
}: {
  data: AdminData
  onReload: () => Promise<void>
  onDeleteReport: (id: string, name: string) => void
  onDeleteBusiness: (b: { id: string; name: string }) => void
  toast: ReturnType<typeof useToast>['toast']
}) {
  const { t } = useLang()
  const [filter, setFilter] = useState<'pendiente' | 'revisado' | 'all'>('pendiente')
  const reports = data.reports.filter((r) => filter === 'all' || r.status === filter)

  async function markReviewed(id: string) {
    try {
      await api(`/api/admin/reports/${id}`, 'PUT', { status: 'revisado' })
      toast({ description: t('reportReviewedOk') })
      await onReload()
    } catch {
      toast({ description: t('errorSaving'), variant: 'destructive' })
    }
  }

  return (
    <div className="mt-6">
      <p className="mb-3 text-sm text-muted-foreground">{t('reportsHint')}</p>
      <div className="mb-3 flex flex-wrap gap-2">
        {(
          [
            ['pendiente', t('reportStatusPending')],
            ['revisado', t('reportStatusReviewed')],
            ['all', t('messagesTab')],
          ] as ['pendiente' | 'revisado' | 'all', string][]
        ).map(([key, label]) => (
          <Button key={key} variant={filter === key ? 'default' : 'outline'} size="sm" className={filter === key ? 'bg-amber-600 hover:bg-amber-700' : ''} onClick={() => setFilter(key)}>
            {label}
          </Button>
        ))}
      </div>
      <div className="max-h-[36rem] space-y-3 overflow-y-auto rounded-lg pr-1">
        {reports.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{t('noReports')}</p>}
        {reports.map((r) => (
          <Card key={r.id} className={r.status === 'pendiente' ? 'border-red-300 bg-red-50/40 dark:border-red-900/60 dark:bg-red-950/20' : ''}>
            <CardContent className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                {r.status === 'pendiente' ? (
                  <Badge className="bg-red-600 text-white hover:bg-red-600">
                    <Flag className="mr-1 h-3 w-3" /> {t('reportStatusPending')}
                  </Badge>
                ) : (
                  <Badge variant="secondary">
                    <Check className="mr-1 h-3 w-3" /> {t('reportStatusReviewed')}
                  </Badge>
                )}
                <h3 className="font-semibold">{r.business.name}</h3>
                {!r.business.active && <Badge variant="secondary">OFF</Badge>}
                <span className="text-xs text-muted-foreground">
                  {new Date(r.createdAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
                <span className="text-xs text-muted-foreground">· {t('reportVisitor')}: {r.visitorId.slice(0, 8)}</span>
              </div>
              <p className="mt-2 whitespace-pre-line rounded-md bg-muted/60 p-3 text-sm leading-relaxed">{r.message}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => navigate({ view: 'business', slug: r.business.slug })}>
                  <Eye className="mr-1.5 h-4 w-4" /> {t('reportViewBusiness')}
                </Button>
                {r.status === 'pendiente' && (
                  <Button variant="outline" size="sm" onClick={() => void markReviewed(r.id)}>
                    <Check className="mr-1.5 h-4 w-4" /> {t('reportMarkReviewed')}
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                  onClick={() => onDeleteBusiness(r.business)}
                >
                  <Trash2 className="mr-1.5 h-4 w-4" /> {t('reportDeleteBusiness')}
                </Button>
                <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onDeleteReport(r.id, `${r.business.name} — ${t('reportsTab')}`)}>
                  {t('delete')}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

// ---------- Negocios (activar/destacar/eliminar) ----------
function BusinessesTab({
  data, onDelete, onReload, toast,
}: {
  data: AdminData
  onDelete: (b: AdminData['businesses'][number]) => void
  onReload: () => Promise<void>
  toast: ReturnType<typeof useToast>['toast']
}) {
  const { lang, t } = useLang()

  async function patch(id: string, payload: Record<string, unknown>) {
    try {
      await api(`/api/admin/businesses/${id}`, 'PUT', payload)
      await onReload()
    } catch {
      toast({ description: t('errorSaving'), variant: 'destructive' })
    }
  }

  return (
    <div className="mt-6">
      <h2 className="mb-3 text-lg font-bold">{t('businessesTab')}</h2>
      <div className="max-h-[36rem] space-y-3 overflow-y-auto rounded-lg pr-1">
        {data.businesses.map((b) => (
          <Card key={b.id}>
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate font-semibold">{pick(lang, b.name, b.nameEn)}</h3>
                  {(data.reportCounts?.[b.id] ?? 0) > 0 && (
                    <Badge className="bg-red-600 text-white hover:bg-red-600">
                      <Flag className="mr-1 h-3 w-3" /> {t('reportedBadge')} ({data.reportCounts[b.id]})
                    </Badge>
                  )}
                  {b.featured && (
                    <Badge className="bg-amber-500 text-white hover:bg-amber-500">
                      <Crown className="mr-1 h-3 w-3" /> {t('featuredLabel')}
                    </Badge>
                  )}
                  {!b.active && <Badge variant="secondary">OFF</Badge>}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {pick(lang, b.category.name, b.category.nameEn)} · {pick(lang, b.municipality.name, b.municipality.nameEn)}, {pick(lang, b.municipality.province.name, b.municipality.province.nameEn)} · {b.products.length} {t('productsCount')}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-medium">
                  <Switch checked={b.active} onCheckedChange={(v) => void patch(b.id, { active: v })} /> {t('activeLabel')}
                </label>
                <label className="flex items-center gap-2 text-xs font-medium">
                  <Switch checked={b.featured} onCheckedChange={(v) => void patch(b.id, { featured: v })} /> <Crown className="h-3.5 w-3.5 text-amber-600" />
                </label>
                <Button variant="outline" size="sm" className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400" onClick={() => onDelete(b)}>
                  <Trash2 className="mr-1.5 h-4 w-4" /> {t('delete')}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

// ---------- Dueños (cuentas de acceso) ----------
function OwnersTab({
  owners, onNew, onReload, onDelete, onReset, toast,
}: {
  owners: OwnerRow[]
  onNew: () => void
  onReload: () => Promise<void>
  onDelete: (o: OwnerRow) => void
  onReset: (o: OwnerRow) => void
  toast: ReturnType<typeof useToast>['toast']
}) {
  const { t } = useLang()

  async function toggle(o: OwnerRow) {
    try {
      await api(`/api/admin/owners/${o.id}`, 'PUT', { active: !o.active })
      await onReload()
    } catch {
      toast({ description: t('errorSaving'), variant: 'destructive' })
    }
  }

  return (
    <div className="mt-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-bold">{t('ownersTab')}</h2>
        <Button className="bg-amber-600 hover:bg-amber-700" onClick={onNew}>
          <UserRoundPlus className="mr-2 h-4 w-4" /> {t('newOwner')}
        </Button>
      </div>
      <div className="max-h-[36rem] space-y-3 overflow-y-auto rounded-lg pr-1">
        {owners.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">{t('ownerNoBusinessYet')}</p>
        )}
        {owners.map((o) => (
          <Card key={o.id}>
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate font-semibold">{o.name || o.email}</h3>
                  {!o.active && <Badge variant="secondary">{t('accessDeactivated')}</Badge>}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {o.email} ·{' '}
                  {o.businessName ? (
                    <span>
                      <Store className="mr-1 inline h-3 w-3 text-amber-600" />
                      {o.businessName}
                    </span>
                  ) : (
                    t('ownerNoBusinessYet')
                  )}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => onReset(o)}>
                  <KeyRound className="mr-1.5 h-4 w-4" /> {t('resetPass')}
                </Button>
                <Button variant="outline" size="sm" onClick={() => void toggle(o)}>
                  {o.active ? t('deactivate') : t('activate')}
                </Button>
                <Button variant="outline" size="sm" className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400" onClick={() => onDelete(o)}>
                  <Trash2 className="mr-1.5 h-4 w-4" /> {t('delete')}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

// ---------- Contraseñas (solicitudes «Olvidé mi contraseña») ----------
// El dueño toca «¿Olvidaste tu contraseña?» en su acceso; la solicitud llega
// aquí. El desarrollador la resuelve poniendo una contraseña temporal (se
// muestra UNA sola vez para enviársela al dueño) o la descarta.
function ResetsTab({
  resets, onReset, onReload, toast,
}: {
  resets: ResetRow[]
  onReset: (row: ResetRow) => void
  onReload: () => Promise<void>
  toast: ReturnType<typeof useToast>['toast']
}) {
  const { t } = useLang()
  const [filter, setFilter] = useState<'pendiente' | 'resuelta' | 'descartada' | 'all'>('pendiente')
  const filtered = resets.filter((r) => filter === 'all' || r.status === filter)

  async function discard(row: ResetRow) {
    try {
      await api(`/api/admin/password-resets/${row.id}`, 'PUT', { action: 'discard' })
      await onReload()
    } catch {
      toast({ description: t('errorSaving'), variant: 'destructive' })
    }
  }

  function statusBadge(r: ResetRow) {
    if (r.status === 'pendiente') {
      return (
        <Badge className="bg-red-600 text-white hover:bg-red-600">
          <KeyRound className="mr-1 h-3 w-3" /> {t('resetStatusPending')}
        </Badge>
      )
    }
    if (r.status === 'resuelta') {
      return (
        <Badge variant="secondary">
          <Check className="mr-1 h-3 w-3" /> {t('resetStatusResolved')}
        </Badge>
      )
    }
    return <Badge variant="outline">{t('resetStatusDiscarded')}</Badge>
  }

  return (
    <div className="mt-6">
      <p className="mb-3 text-sm text-muted-foreground">{t('resetsHint')}</p>
      <div className="mb-3 flex flex-wrap gap-2">
        {(
          [
            ['pendiente', t('resetStatusPending')],
            ['resuelta', t('resetStatusResolved')],
            ['descartada', t('resetStatusDiscarded')],
            ['all', t('resetStatusAll')],
          ] as ['pendiente' | 'resuelta' | 'descartada' | 'all', string][]
        ).map(([key, label]) => (
          <Button key={key} variant={filter === key ? 'default' : 'outline'} size="sm" className={filter === key ? 'bg-amber-600 hover:bg-amber-700' : ''} onClick={() => setFilter(key)}>
            {label}
          </Button>
        ))}
      </div>
      <div className="max-h-[36rem] space-y-3 overflow-y-auto rounded-lg pr-1">
        {filtered.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{t('noResets')}</p>}
        {filtered.map((r) => (
          <Card key={r.id} className={r.status === 'pendiente' ? 'border-amber-300 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/30' : ''}>
            <CardContent className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                {statusBadge(r)}
                <h3 className="font-semibold">{r.email}</h3>
                <span className="text-xs text-muted-foreground">
                  {new Date(r.createdAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
                {r.resolvedAt && r.status !== 'pendiente' && (
                  <span className="text-xs text-muted-foreground">
                    · {new Date(r.resolvedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {r.ownerName ? (
                  <>
                    {r.ownerName} ·{' '}
                    {r.businessName ? (
                      <span>
                        <Store className="mr-1 inline h-3 w-3 text-amber-600" />
                        {r.businessName}
                      </span>
                    ) : (
                      t('ownerNoBusinessYet')
                    )}
                    {r.ownerActive === false && ` · ${t('accessDeactivated')}`}
                  </>
                ) : (
                  t('resetOwnerNotFound')
                )}
              </p>
              {r.status === 'pendiente' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    className="bg-amber-600 hover:bg-amber-700"
                    onClick={() => onReset(r)}
                  >
                    <KeyRound className="mr-1.5 h-4 w-4" /> {t('resetPass')}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => void discard(r)}>
                    {t('resetDiscardAction')}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

// ---------- Diálogo: resetear la contraseña ----------
// Dos entradas: una solicitud de la bandeja (por el correo del dueño) o una
// cuenta de la pestaña Dueños directamente. Genera una contraseña temporal
// (editable), la aplica en el servidor y la muestra UNA sola vez para que
// el desarrollador se la envíe al dueño. La cuenta y su negocio no se tocan.
function ResetDialog({
  target, onClose, onDone, toast,
}: {
  target: { kind: 'request'; row: ResetRow } | { kind: 'owner'; owner: OwnerRow }
  onClose: () => void
  onDone: () => Promise<void>
  toast: ReturnType<typeof useToast>['toast']
}) {
  const { t } = useLang()
  const [password, setPassword] = useState(() => generateTempPassword())
  const [busy, setBusy] = useState(false)
  // Tras el reset se muestra la contraseña definitiva una sola vez.
  const [finalPassword, setFinalPassword] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const ownerLabel = target.kind === 'request'
    ? target.row.email
    : target.owner.email
  const ownerId = target.kind === 'owner' ? target.owner.id : target.row.ownerId

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      let result: string | null = null
      if (target.kind === 'request') {
        // El server acepta la contraseña elegida o genera una si viene vacía.
        const r = await api<{ ok: true; password: string }>(
          `/api/admin/password-resets/${target.row.id}`,
          'PUT',
          { action: 'reset', password: password.trim() },
        )
        result = r.password
      } else {
        await api<{ ok: true }>(`/api/admin/owners/${target.owner.id}`, 'PUT', { password: password.trim() })
        result = password.trim()
      }
      // Muestra la pantalla de contraseña SIN cerrar el diálogo: el
      // desarrollador la ve (y la copia) hasta que pulsa «Volver al acceso»,
      // que es cuando se cierra y se recarga el panel.
      setFinalPassword(result)
    } catch (err) {
      const msg = String(err)
      toast({
        description: msg.includes('owner_not_found') ? t('resetOwnerNotFound') : t('errorSaving'),
        variant: 'destructive',
      })
    } finally {
      setBusy(false)
    }
  }

  async function copyPassword() {
    if (!finalPassword) return
    try {
      await navigator.clipboard.writeText(finalPassword)
      setCopied(true)
      toast({ description: t('resetCopied') })
    } catch {
      // Sin acceso al portapapeles: la contraseña sigue visible para copiarla a mano.
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && (finalPassword ? void onDone() : onClose())}>
      <DialogContent className="sm:max-w-md">
        {finalPassword ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Check className="h-5 w-5 text-emerald-600" /> {t('resetPass')}
              </DialogTitle>
              <DialogDescription>
                {ownerLabel} · {t('resetDoneText')}
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-md bg-muted px-3 py-2 font-mono text-base font-bold tracking-wide">
                {finalPassword}
              </code>
              <Button variant="outline" size="icon" onClick={() => void copyPassword()} aria-label={t('resetCopied')} title={t('resetCopied')}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            {copied && <p className="text-xs text-emerald-600 dark:text-emerald-400">{t('resetCopied')}</p>}
            <DialogFooter>
              <Button onClick={() => void onDone()}>{t('forgotPasswordClose')}</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-amber-600" /> {t('resetPass')}
              </DialogTitle>
              <DialogDescription>{ownerLabel}</DialogDescription>
            </DialogHeader>
            <form className="space-y-4" onSubmit={submit}>
              <div className="space-y-1.5">
                <Label htmlFor="reset-pass">{t('resetTempPassword')}</Label>
                <div className="flex gap-2">
                  <PasswordInput id="reset-pass" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required />
                  <Button type="button" variant="outline" size="icon" className="shrink-0" onClick={() => setPassword(generateTempPassword())} aria-label={t('resetGenerate')} title={t('resetGenerate')}>
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose}>{t('cancel')}</Button>
                <Button type="submit" className="bg-amber-600 hover:bg-amber-700" disabled={busy || ownerId === null}>
                  {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {t('resetConfirm')}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

// Contraseña temporal legible (misma idea que en la API): 10 caracteres sin
// l/I/1/O/0 para que el dueño no se equivoque al escribirla.
function generateTempPassword(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  let out = ''
  for (let i = 0; i < 10; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  return out
}

// ---------- Diálogo: crear cuenta de dueño ----------
function OwnerDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => Promise<void> }) {
  const { t } = useLang()
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '' })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await api('/api/admin/owners', 'POST', form)
      toast({ description: t('ownerCreatedOk') })
      await onSaved()
    } catch (err) {
      const msg = String(err)
      toast({
        description: msg.includes('email_taken') ? t('ownerEmailTaken') : t('errorSaving'),
        variant: 'destructive',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserRoundPlus className="h-5 w-5 text-amber-600" /> {t('newOwner')}
          </DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-1.5">
            <Label htmlFor="new-owner-name">{t('ownerNameLabel')}</Label>
            <Input id="new-owner-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-owner-email">{t('email')} *</Label>
            <Input id="new-owner-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-owner-pass">{t('ownerPass')} *</Label>
            <PasswordInput id="new-owner-pass" autoComplete="new-password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{t('cancel')}</Button>
            <Button type="submit" className="bg-amber-600 hover:bg-amber-700" disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {t('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ---------- Ajustes del sitio + contraseña del desarrollador ----------
function SettingsTab({ data, onReload }: { data: AdminData; onReload: () => Promise<void> }) {
  const { t } = useLang()
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState(() => ({
    siteName: data.settings.siteName || '',
    tagline: data.settings.tagline || '',
    taglineEn: data.settings.taglineEn || '',
    contactEmail: data.settings.contactEmail || '',
    contactPhone: data.settings.contactPhone || '',
    telegram: data.settings.telegram || '',
  }))
  const [pass, setPass] = useState({ currentPassword: '', newPassword: '' })

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await api('/api/admin/settings', 'PUT', { settings: form })
      toast({ description: t('savedOk') })
      await onReload()
    } catch {
      toast({ description: t('errorSaving'), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    try {
      await api('/api/auth/change-password', 'POST', pass)
      toast({ description: t('passwordChanged') })
      setPass({ currentPassword: '', newPassword: '' })
    } catch {
      toast({ description: t('errorSaving'), variant: 'destructive' })
    }
  }

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <Card>
        <CardContent className="p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Settings className="h-5 w-5 text-amber-600" /> {t('settingsTab')}
          </h2>
          <form className="mt-4 space-y-3" onSubmit={saveSettings}>
            <div className="space-y-1.5">
              <Label htmlFor="set-name">{t('siteName')}</Label>
              <Input id="set-name" value={form.siteName} onChange={(e) => setForm({ ...form, siteName: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="set-tag">{t('tagline')}</Label>
              <Input id="set-tag" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="set-tagen">{t('taglineEn')}</Label>
              <Input id="set-tagen" value={form.taglineEn} onChange={(e) => setForm({ ...form, taglineEn: e.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="set-mail">{t('contactEmail')}</Label>
                <Input id="set-mail" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-phone">{t('contactPhone')}</Label>
                <Input id="set-phone" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-tg">{t('contactTelegram')}</Label>
                <Input id="set-tg" placeholder="@usuario" value={form.telegram} onChange={(e) => setForm({ ...form, telegram: e.target.value })} />
              </div>
            </div>
            <Button type="submit" className="bg-amber-600 hover:bg-amber-700" disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {t('save')}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <KeyRound className="h-5 w-5 text-amber-600" /> {t('changePassword')}
          </h2>
          <form className="mt-4 space-y-3" onSubmit={changePassword}>
            <div className="space-y-1.5">
              <Label htmlFor="dev-cur">{t('currentPassword')}</Label>
              <PasswordInput id="dev-cur" autoComplete="current-password" value={pass.currentPassword} onChange={(e) => setPass({ ...pass, currentPassword: e.target.value })} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dev-new">{t('newPassword')}</Label>
              <PasswordInput id="dev-new" autoComplete="new-password" minLength={8} value={pass.newPassword} onChange={(e) => setPass({ ...pass, newPassword: e.target.value })} required />
            </div>
            <Button type="submit" variant="outline">
              <KeyRound className="mr-2 h-4 w-4" /> {t('changePassword')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
