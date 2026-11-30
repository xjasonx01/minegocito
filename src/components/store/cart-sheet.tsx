'use client'

// Panel lateral del carrito: lista del pedido con cantidades, datos
// opcionales del comprador y botón "Comprar por WhatsApp" que abre un chat
// con el dueño del negocio llevando todos los productos y el total.
//
// Cada producto se cobra en SU moneda (puede haber monedas mezcladas y el
// total se muestra agrupado por moneda) y, si la cantidad alcanza el umbral
// mayorista definido por el dueño, el precio anterior se muestra tachado
// junto al nuevo precio mayorista.

import { useCallback, useState } from 'react'
import {
  Minus,
  PackageOpen,
  Plus,
  Send,
  ShoppingCart,
  Tag,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Badge } from '@/components/ui/badge'
import { useLang } from '@/lib/lang-context'
import { useCart } from '@/lib/cart-store'
import { isWholesaleApplied, unitPriceFor } from '@/lib/pricing'
import { fillTemplate, formatPrice, formatTotalsByCurrency, pick, type Business } from '@/components/store/types'

type Props = {
  business: Business
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CartSheet({ business, open, onOpenChange }: Props) {
  const { lang, t } = useLang()
  // Precio unitario vigente según la cantidad (venta mayorista) y moneda por
  // defecto para los carritos guardados sin moneda. El servidor recalcula
  // igual al registrar el pedido.
  const priceFor = useCallback(
    (productId: string, qty: number) => {
      const p = business.products.find((pr) => pr.id === productId)
      return p ? unitPriceFor(p, qty) : undefined
    },
    [business.products],
  )
  const { items, count, totals, setQty, remove, clear } = useCart(business.id, {
    defaultCurrency: business.currency,
    priceFor,
  })
  const [buyerName, setBuyerName] = useState('')
  const [note, setNote] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  // Envuelve el cambio de apertura del panel: al reabrir después de un
  // envío se muestra de nuevo el pedido (patrón de handler, sin efectos).
  const handleOpenChange = (next: boolean) => {
    if (next) setSent(false)
    onOpenChange(next)
  }

  const waNumber = business.whatsapp || (business.phone ? business.phone.replace(/[^0-9]/g, '') : '')

  const buildMessage = (): string => {
    const lines: string[] = []
    if (lang === 'en') {
      lines.push(`Hello ${business.name}! I'd like to place this order:`)
    } else {
      lines.push(`Hola ${business.name}! Quiero hacer este pedido:`)
    }
    lines.push('')
    for (const item of items) {
      // Precio y moneda reales del catálogo (mayorista si la cantidad lo activa)
      const product = business.products.find((p) => p.id === item.productId)
      const cur = item.currency || business.currency
      const unit = product ? unitPriceFor(product, item.qty) : item.price
      const applied = product ? isWholesaleApplied(product, item.qty) : false
      const line = formatPrice(unit * item.qty, cur)
      if (applied) {
        lines.push(`• ${item.qty} × ${item.name} — ${line} (${t('whatsappWholesaleTag')}: ${formatPrice(unit, cur)})`)
      } else {
        lines.push(`• ${item.qty} × ${item.name} — ${line}`)
      }
    }
    lines.push('')
    lines.push(`${lang === 'en' ? 'Total' : 'Total'}: ${formatTotalsByCurrency(totals)}`)
    if (buyerName.trim()) {
      lines.push('')
      lines.push(`${lang === 'en' ? 'Name' : 'Nombre'}: ${buyerName.trim()}`)
    }
    if (note.trim()) {
      lines.push(`${lang === 'en' ? 'Note' : 'Nota'}: ${note.trim()}`)
    }
    lines.push('')
    lines.push(lang === 'en' ? '(Sent from Minegocito)' : '(Enviado desde Minegocito)')
    return lines.join('\n')
  }

  // Registra el pedido en la bandeja del dueño (la cantidad y el precio
  // reales los recalcula el servidor). Con tope de 5 segundos: si la red
  // está lenta o sin conexión, el envío por WhatsApp no se bloquea — la
  // bandeja es un extra, el canal de venta sigue siendo WhatsApp.
  const saveOrder = async (): Promise<void> => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)
    try {
      await fetch('/api/public/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId: business.id,
          items: items.map((i) => ({ productId: i.productId, qty: i.qty })),
          buyerName: buyerName.trim() || undefined,
          buyerNote: note.trim() || undefined,
        }),
        signal: controller.signal,
      })
    } catch {
      // Sin registro en la bandeja igual se puede comprar por WhatsApp.
    } finally {
      clearTimeout(timer)
    }
  }

  const buy = async () => {
    if (!waNumber || items.length === 0 || busy) return
    setBusy(true)
    try {
      await saveOrder()
    } finally {
      setBusy(false)
    }
    const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(buildMessage())}`
    window.open(url, '_blank', 'noopener,noreferrer')
    setSent(true)
    clear()
    setBuyerName('')
    setNote('')
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5 text-amber-600" />
            {t('cartTitle')}
          </SheetTitle>
          <SheetDescription>
            {pick(lang, business.name, business.nameEn)} ·{' '}
            {count > 0 ? (
              <>
                {count} {count === 1 ? t('cartItemSingular') : t('cartItemsPlural')}
              </>
            ) : (
              t('cartEmptyHint')
            )}
          </SheetDescription>
        </SheetHeader>

        {sent ? (
          // Confirmación tras abrir WhatsApp con el pedido
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Send className="h-7 w-7" />
            </span>
            <p className="font-semibold">{t('orderSentTitle')}</p>
            <p className="text-sm leading-relaxed text-muted-foreground">{t('orderSentText')}</p>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {t('cartClose')}
            </Button>
          </div>
        ) : items.length === 0 ? (
          // Carrito vacío
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <PackageOpen className="h-10 w-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{t('cartEmpty')}</p>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {t('cartKeepBrowsing')}
            </Button>
          </div>
        ) : (
          <>
            {/* Lista de productos del pedido */}
            <div className="flex-1 overflow-y-auto px-4 py-3">
              <ul className="space-y-3">
                {items.map((item) => {
                  // Producto en el catálogo: define stock, precio vigente
                  // (mayorista si la cantidad alcanza el umbral) y moneda
                  // (si el producto ya no está, se usa lo guardado en el carrito)
                  const product = business.products.find((p) => p.id === item.productId)
                  const stock = product?.stock
                  const maxQty = Math.max(1, stock ?? item.qty)
                  const atMax = item.qty >= maxQty
                  const soldOut = stock === 0
                  const cur = item.currency || business.currency
                  const unit = product ? unitPriceFor(product, item.qty) : item.price
                  const baseUnit = product ? product.price : item.price
                  const applied = product ? isWholesaleApplied(product, item.qty) : false
                  // Pista mayorista mientras no se alcanza el umbral
                  const wsQty = product?.wholesaleQty ?? null
                  const wsPrice = product?.wholesalePrice ?? null
                  const wsHint =
                    !applied && wsQty != null && wsPrice != null && !soldOut
                      ? fillTemplate(t('wholesaleMoreNeeded'), {
                          qty: Math.max(0, wsQty - item.qty),
                          price: formatPrice(wsPrice, cur),
                        })
                      : null
                  return (
                    <li key={item.productId} className="rounded-lg border p-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold leading-snug">{item.name}</span>
                        <button
                          type="button"
                          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => remove(item.productId)}
                          aria-label={`${t('cartRemove')}: ${item.name}`}
                          title={t('cartRemove')}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground">
                          {/* Precio anterior tachado + nuevo precio mayorista */}
                          {applied ? (
                            <>
                              <s className="mr-1">{formatPrice(baseUnit, cur)}</s>
                              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                {formatPrice(unit, cur)}
                              </span>
                            </>
                          ) : (
                            formatPrice(unit, cur)
                          )}
                          {' × '}
                          {item.qty}
                        </span>
                        {/* Control de cantidad, con tope de stock */}
                        <div className="flex items-center gap-1">
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => setQty(item.productId, item.qty - 1, maxQty)}
                            aria-label={t('cartDecrease')}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </Button>
                          <span className="w-8 text-center text-sm font-bold">{item.qty}</span>
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => setQty(item.productId, item.qty + 1, maxQty)}
                            disabled={atMax}
                            aria-label={atMax ? t('stockMaxReached') : t('cartIncrease')}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      <div className="mt-1 flex items-end justify-between gap-2">
                        <span className="text-[11px] leading-tight text-muted-foreground">
                          {soldOut
                            ? t('stockSoldOut')
                            : maxQty === 1
                              ? t('stockUniqueHint')
                              : atMax
                                ? t('stockMaxReached')
                                : `${t('stockRemaining')}: ${maxQty - item.qty}`}
                        </span>
                        <span className="text-sm font-bold text-amber-600">
                          {formatPrice(unit * item.qty, cur)}
                        </span>
                      </div>
                      {applied && (
                        <Badge className="mt-2 bg-emerald-600 text-white hover:bg-emerald-600">
                          <Tag className="mr-1 h-3 w-3" /> {t('wholesaleBadge')}
                        </Badge>
                      )}
                      {wsHint && !applied && (
                        <p className="mt-1 text-[11px] font-medium leading-tight text-emerald-600 dark:text-emerald-400">
                          {wsHint}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>

              {/* Datos opcionales del comprador */}
              <div className="mt-4 space-y-2">
                <Input
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder={t('cartYourName')}
                  maxLength={60}
                />
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('cartNote')}
                  maxLength={200}
                />
              </div>
            </div>

            {/* Total y botón de compra */}
            <SheetFooter className="border-t">
              <div className="flex items-center justify-between text-base font-bold">
                <span>{t('cartTotal')}</span>
                <span className="text-amber-600">{formatTotalsByCurrency(totals)}</span>
              </div>
              <Separator />
              {waNumber ? (
                <Button
                  size="lg"
                  className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
                  onClick={() => void buy()}
                  disabled={busy}
                >
                  <Send className="mr-2 h-4 w-4" />
                  {t('cartBuyWhatsapp')}
                </Button>
              ) : (
                <p className="text-center text-xs leading-relaxed text-muted-foreground">
                  {t('cartNoWhatsapp')}
                </p>
              )}
              <Button variant="ghost" size="sm" className="w-full" onClick={() => clear()}>
                <Trash2 className="mr-2 h-4 w-4" />
                {t('cartClear')}
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
