'use client'

// ---------- Bandeja de pedidos ----------
// Los pedidos llegan cuando un comprador pulsa "Comprar por WhatsApp":
// el navegador del comprador los registra en /api/public/orders y aquí
// el dueño ve qué quería cada comprador, ajusta lo que realmente vendió
// (cantidades, quitar o agregar productos) y al aceptar se descuenta del
// catálogo exactamente esa lista. Descartar no toca el stock.
//
// Cada línea muestra su precio en la moneda del producto al pedirse y, si el
// dueño configuró venta mayorista, el precio por unidad se recalcula con la
// regla vigente del catálogo según la cantidad final confirmada.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, ClipboardList, Loader2, Minus, Plus, Trash2, X } from 'lucide-react'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { useLang } from '@/lib/lang-context'
import { api } from '@/lib/api-client'
import { isWholesaleApplied, unitPriceFor } from '@/lib/pricing'
import { fillTemplate, formatPrice, formatTotalsByCurrency, type Business } from '@/components/store/types'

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

// Estilos del badge por estado. "concretado" es el nombre interno antiguo
// de "vendido" (pedidos guardados antes de la renombración): se muestra
// igual que "vendido" para que los pedidos viejos no se vean rotos.
const ORDER_STATUS_BADGE: Record<string, string> = {
  pendiente: 'bg-amber-500 text-white hover:bg-amber-500',
  vendido: 'bg-emerald-600 text-white hover:bg-emerald-600',
  concretado: 'bg-emerald-600 text-white hover:bg-emerald-600',
  cancelado: 'bg-muted text-muted-foreground hover:bg-muted',
}

// Un pedido está atendido cuando ya se marcó vendido o no vendido
// (incluye el estado interno antiguo "concretado").
function isProcessed(status: string): boolean {
  return status !== 'pendiente'
}

export function OrdersCard({
  business, onChanged, onPendingCount, toast, t,
}: {
  business: Business
  onChanged: () => Promise<void>
  /** Informa al panel cuántos pedidos pendientes hay (badge de la pestaña) */
  onPendingCount?: (count: number) => void
  toast: ReturnType<typeof useToast>['toast']
  t: (key: Parameters<ReturnType<typeof useLang>['t']>[0]) => string
}) {
  const { lang } = useLang()
  const [orders, setOrders] = useState<OrderRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [cleaning, setCleaning] = useState(false)
  const [adjustOrder, setAdjustOrder] = useState<OrderRow | null>(null)
  const [deleteOrder, setDeleteOrder] = useState<OrderRow | null>(null)
  const [confirmClean, setConfirmClean] = useState(false)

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

  // Descartar: el comprador no compró, el stock no cambia.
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

  // Eliminar un pedido ya atendido: lo saca de la bandeja para siempre.
  // No toca el stock (el pendiente nunca lo descontó; el atendido ya lo hizo).
  async function remove(id: string) {
    if (busyId) return
    setBusyId(id)
    try {
      await api(`/api/owner/orders/${id}`, 'DELETE')
      toast({ description: t('orderDeleteOk') })
      await load()
    } catch {
      toast({ description: t('errorSaving'), variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  // Limpiar la bandeja: elimina todos los vendidos y no vendidos de golpe.
  async function cleanProcessed() {
    if (cleaning) return
    setCleaning(true)
    try {
      await api('/api/owner/orders', 'DELETE')
      toast({ description: t('ordersCleanOk') })
      await load()
    } catch {
      toast({ description: t('errorSaving'), variant: 'destructive' })
    } finally {
      setCleaning(false)
      setConfirmClean(false)
    }
  }

  const list = orders ?? []
  const pendingCount = list.filter((o) => o.status === 'pendiente').length
  const processedCount = list.filter((o) => isProcessed(o.status)).length

  // Avisa al panel del dueño cuántos pendientes hay (badge de la pestaña).
  useEffect(() => {
    onPendingCount?.(pendingCount)
  }, [pendingCount, onPendingCount])

  return (
    <Card className="mt-6">
      <CardContent className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <ClipboardList className="h-5 w-5 text-amber-600" /> {t('ordersTitle')}
            {pendingCount > 0 && (
              <Badge className="bg-amber-500 text-white hover:bg-amber-500">{pendingCount}</Badge>
            )}
          </h2>
          {processedCount > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              disabled={cleaning || !!busyId}
              onClick={() => setConfirmClean(true)}
            >
              <Trash2 className="mr-1.5 h-4 w-4" /> {t('ordersClean')}
            </Button>
          )}
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('ordersHint')}</p>

        <div className="mt-4 space-y-3">
          {failed && (
            <p className="py-4 text-center text-sm text-muted-foreground">{t('ordersLoadError')}</p>
          )}
          {orders && orders.length === 0 && (
            <p className="py-4 text-center text-sm text-muted-foreground">{t('ordersEmpty')}</p>
          )}
          {list.map((o) => {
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
              o.status === 'vendido' || o.status === 'concretado'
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
                {o.status === 'pendiente' ? (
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
                ) : (
                  /* Ya atendido (vendido o no vendido): el dueño puede
                     eliminarlo de la bandeja cuando quiera despejarla */
                  <div className="mt-3 flex justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      disabled={!!busyId}
                      onClick={() => setDeleteOrder(o)}
                      aria-label={t('delete')}
                    >
                      <Trash2 className="mr-1.5 h-4 w-4" /> {t('delete')}
                    </Button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </CardContent>

      {/* Diálogo para vender: ajusta lo que realmente se vendió antes de
          descontar el stock del catálogo */}
      {adjustOrder && (
        <ConfirmOrderDialog
          order={adjustOrder}
          business={business}
          onClose={() => setAdjustOrder(null)}
          onDone={async () => {
            setAdjustOrder(null)
            await load()
            // Vender descuenta stock: sincroniza el catálogo y las fichas públicas.
            await onChanged()
          }}
          toast={toast}
          t={t}
        />
      )}

      {/* Confirmación: eliminar un pedido atendido */}
      <AlertDialog open={!!deleteOrder} onOpenChange={(o) => !o && setDeleteOrder(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('ordersDeleteConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('ordersDeleteConfirmDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              disabled={!!busyId}
              onClick={(e) => {
                e.preventDefault()
                if (deleteOrder) void remove(deleteOrder.id)
                setDeleteOrder(null)
              }}
            >
              {t('delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmación: limpiar todos los atendidos */}
      <AlertDialog open={confirmClean} onOpenChange={setConfirmClean}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('ordersCleanConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('ordersCleanConfirmDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              disabled={cleaning}
              onClick={(e) => {
                e.preventDefault()
                void cleanProcessed()
              }}
            >
              {cleaning ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
              {t('delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}

// ---------- Diálogo: marcar como vendido ajustando el stock ----------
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
        action: 'vendido',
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
