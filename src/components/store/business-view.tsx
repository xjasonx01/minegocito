'use client'

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Check, Clock, Flag, Globe, Instagram, Loader2, Mail, MapPin, MessageCircle, Minus, Package, Phone, Facebook, Plus, Send, ShoppingCart, Star, X, ZoomIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { useLang } from '@/lib/lang-context'
import { useCart } from '@/lib/cart-store'
import { useToast } from '@/hooks/use-toast'
import { ContactButtons, InfoRow, Stars, CategoryIcon } from '@/components/store/ui-bits'
import { MapPreview } from '@/components/store/map-preview'
import { CartSheet } from '@/components/store/cart-sheet'
import { isWholesaleApplied, unitPriceFor } from '@/lib/pricing'
import { fillTemplate, formatPrice, formatTotalsByCurrency, pick, type Business, type Product } from '@/components/store/types'

type Props = {
  business: Business
  onBack: () => void
}

export function BusinessView({ business, onBack }: Props) {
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
  const cart = useCart(business.id, { defaultCurrency: business.currency, priceFor })
  const [cartOpen, setCartOpen] = useState(false)

  const hasContactInfo = !!(business.address || business.phone || business.hours || business.email ||
    business.website || business.instagram || business.facebook ||
    business.whatsappGroup || business.telegramGroup)
  const hasMap = !!(business.address || (typeof business.lat === 'number' && typeof business.lng === 'number'))

  // Catálogo ordenado por valoración de los visitantes: los productos con más
  // estrellas aparecen al principio de la ficha del negocio; a igual nota
  // manda el orden que definió el dueño (sortOrder). El servidor ya envía el
  // catálogo ordenado, esto lo refuerza en el cliente tras valorar un
  // producto sin recargar.
  const sortedProducts = [...business.products].sort(
    (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.sortOrder - b.sortOrder,
  )

  return (
    <div className="flex flex-col">
      {/* Portada */}
      <div className="relative h-56 w-full overflow-hidden bg-muted sm:h-72">
        {business.coverUrl && (
          <img src={business.coverUrl} alt={business.name} className="h-full w-full object-cover" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
        <Button
          variant="secondary"
          size="sm"
          className="absolute left-4 top-4 shadow-md"
          onClick={onBack}
          aria-label={t('back')}
        >
          <ArrowLeft className="mr-1 h-4 w-4" /> {t('back')}
        </Button>
        <div className="absolute bottom-4 left-4 right-4 text-white">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-amber-500 text-white hover:bg-amber-500">
              <CategoryIcon icon={business.category.icon} className="mr-1 h-3 w-3" />
              {pick(lang, business.category.name, business.category.nameEn)}
            </Badge>
            <Badge className="bg-white/20 backdrop-blur hover:bg-white/20">
              <MapPin className="mr-1 h-3 w-3" />
              {pick(lang, business.municipality.name, business.municipality.nameEn)} · {pick(lang, business.municipality.province.name, business.municipality.province.nameEn)}
            </Badge>
            {business.delivery && (
              <Badge className="bg-emerald-600 hover:bg-emerald-600">{t('delivery')}</Badge>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-extrabold drop-shadow sm:text-4xl">
            {pick(lang, business.name, business.nameEn)}
          </h1>
        </div>
      </div>

      <div className="mx-auto w-full max-w-6xl px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Stars value={business.rating} />
          <ContactButtons business={business} />
        </div>

        <p className="mt-4 text-sm leading-relaxed text-foreground/90 sm:text-base">
          {pick(lang, business.description, business.descriptionEn)}
        </p>

        {/* Valoración y reporte de visitantes: el visitante puntúa el negocio
            (la media recalculada ordena el inicio) o lo reporta como estafa;
            el desarrollador evalúa cada reporte y decide si lo elimina. */}
        <Card className="mt-6">
          <CardContent className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
            <RateBusiness business={business} />
            <ReportBusiness business={business} />
          </CardContent>
        </Card>

        {/* Datos de contacto */}
        {hasContactInfo && (
          <Card className="mt-6">
            <CardContent className="grid gap-4 p-5 sm:grid-cols-3">
              {business.address && <InfoRow icon={MapPin} label={t('address')} value={business.address} />}
              {business.phone && <InfoRow icon={Phone} label={t('phone')} value={business.phone} />}
              {business.hours && <InfoRow icon={Clock} label={t('hours')} value={business.hours} />}
              {business.email && (
                <InfoRow
                  icon={Mail}
                  label={t('bizEmail')}
                  value={business.email}
                  href={`mailto:${business.email}`}
                />
              )}
              {business.website && (
                <InfoRow
                  icon={Globe}
                  label={t('bizWebsite')}
                  value={business.website.replace(/^https?:\/\//, '')}
                  href={business.website}
                  external
                />
              )}
              {business.instagram && (
                <InfoRow
                  icon={Instagram}
                  label={t('bizInstagram')}
                  value={`@${business.instagram.replace(/^@/, '')}`}
                  href={`https://instagram.com/${business.instagram.replace(/^@/, '')}`}
                  external
                />
              )}
              {business.facebook && (
                <InfoRow
                  icon={Facebook}
                  label={t('bizFacebook')}
                  value={business.facebook.replace(/^https?:\/\/(www\.)?/, '')}
                  href={business.facebook.startsWith('http') ? business.facebook : `https://facebook.com/${business.facebook}`}
                  external
                />
              )}
              {business.whatsappGroup && (
                <InfoRow
                  icon={MessageCircle}
                  label={t('whatsappGroup')}
                  value={t('joinGroup')}
                  href={business.whatsappGroup}
                  external
                />
              )}
              {business.telegramGroup && (
                <InfoRow
                  icon={Send}
                  label={t('telegramGroup')}
                  value={t('joinGroup')}
                  href={business.telegramGroup}
                  external
                />
              )}
            </CardContent>
          </Card>
        )}

        {/* Ubicación en Google Maps */}
        {hasMap && (
          <section className="mt-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl">
                <MapPin className="h-5 w-5 text-amber-600" /> {t('mapTitle')}
              </h2>
            </div>
            <MapPreview
              source={{
                lat: business.lat,
                lng: business.lng,
                address: business.address,
                locality: [
                  pick(lang, business.municipality.name, business.municipality.nameEn),
                  pick(lang, business.municipality.province.name, business.municipality.province.nameEn),
                  'Cuba',
                ].filter(Boolean).join(', '),
              }}
            />
          </section>
        )}

        {/* Catálogo */}
        <h2 className="mt-8 flex items-center gap-2 text-lg font-bold sm:text-xl">
          <Package className="h-5 w-5 text-amber-600" />
          {t('menu')}
          <span className="text-sm font-normal text-muted-foreground">
            ({business.products.length} {t('productsCount')})
          </span>
        </h2>

        {business.products.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">{t('productsEmpty')}</p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sortedProducts.map((p) => (
              <ProductCard key={p.id} product={p} fallbackCurrency={business.currency} qty={cart.qtyOf(p.id)} onAdd={cart.add} onSetQty={cart.setQty} />
            ))}
          </div>
        )}
      </div>

      {/* Barra flotante del carrito: abre el resumen del pedido */}
      {cart.count > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
          <Button
            size="lg"
            className="h-12 max-w-full rounded-full bg-amber-500 px-5 text-base font-bold text-white shadow-xl hover:bg-amber-600 sm:px-6"
            onClick={() => setCartOpen(true)}
          >
            <ShoppingCart className="mr-2 h-5 w-5 shrink-0" />
            {cart.count} {cart.count === 1 ? t('cartItemSingular') : t('cartItemsPlural')}
            <span aria-hidden>·</span>
            <span className="truncate">{formatTotalsByCurrency(cart.totals)}</span>
            <span className="ml-1 hidden shrink-0 sm:inline">· {t('cartViewOrder')}</span>
          </Button>
        </div>
      )}

      {/* Panel del carrito con el botón de Comprar por WhatsApp */}
      <CartSheet business={business} open={cartOpen} onOpenChange={setCartOpen} />
    </div>
  )
}

// ---------- Valoración de visitantes ----------
// Puntuación de 1 a 5 estrellas. Cada visitante (identificado con una cookie
// anónima, sin necesidad de cuenta) valora el negocio y puede cambiar su
// nota. El servidor recalcula la media y la guarda en el negocio: los mejor
// valorados suben en la página de inicio.
function RateBusiness({ business }: { business: Business }) {
  const { t } = useLang()
  const { toast } = useToast()
  const [avg, setAvg] = useState(business.rating)
  const [count, setCount] = useState(business.ratingCount ?? 0)
  const [myStars, setMyStars] = useState(0)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  async function rate(stars: number) {
    if (busy) return
    setBusy(true)
    setMyStars(stars)
    try {
      const res = await fetch(`/api/public/businesses/${business.slug}/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stars }),
      })
      const json = (await res.json().catch(() => ({}))) as { rating?: number; ratingCount?: number }
      if (!res.ok) throw new Error('rate_failed')
      setAvg(json.rating ?? avg)
      setCount(json.ratingCount ?? count)
      setSent(true)
      toast({ description: t('rateThanks') })
    } catch {
      setMyStars(0)
      toast({ description: t('rateError'), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-w-0 flex-1">
      <h3 className="font-semibold">{t('rateTitle')}</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">{t('rateHint')}</p>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <div className="flex" role="radiogroup" aria-label={t('rateTitle')}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={myStars === n}
              aria-label={`${n}/5`}
              disabled={busy}
              className="p-0.5 transition-transform hover:scale-110 disabled:opacity-60"
              onClick={() => void rate(n)}
            >
              <Star
                className={
                  'h-6 w-6 transition-colors ' +
                  (n <= myStars
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-muted-foreground/50 hover:fill-amber-200 hover:text-amber-300')
                }
              />
            </button>
          ))}
        </div>
        <span className="text-sm font-bold text-amber-600">{avg.toFixed(1)}</span>
        <span className="text-xs text-muted-foreground">
          {count > 0 ? `(${fillTemplate(t('ratingCount'), { n: count })})` : t('rateFirst')}
        </span>
        {sent && <Check className="h-4 w-4 text-emerald-600" aria-hidden />}
      </div>
    </div>
  )
}

// ---------- Reporte de estafa ----------
// El botón abre un diálogo donde el visitante le explica al desarrollador por
// qué considera una estafa el negocio. El reporte queda registrado en el
// panel del desarrollador para evaluar si eliminar o no el negocio.
function ReportBusiness({ business }: { business: Business }) {
  const { t } = useLang()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      const res = await fetch(`/api/public/businesses/${business.slug}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string }
      if (res.ok) {
        setOpen(false)
        setMessage('')
        toast({ description: t('reportSent') })
      } else if (json.error === 'already_reported') {
        setOpen(false)
        toast({ description: t('reportAlreadySent') })
      } else {
        toast({ description: t('reportError'), variant: 'destructive' })
      }
    } catch {
      toast({ description: t('reportError'), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="shrink-0 sm:border-l sm:border-border sm:pl-5">
      <Button
        variant="outline"
        size="sm"
        className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-400"
        onClick={() => setOpen(true)}
      >
        <Flag className="mr-1.5 h-4 w-4" /> {t('reportBusiness')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Flag className="h-5 w-5 text-red-600" /> {t('reportTitle')}
            </DialogTitle>
            <DialogDescription>{t('reportDesc')}</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={submit}>
            <Textarea
              required
              rows={4}
              maxLength={2000}
              placeholder={t('reportPlaceholder')}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              aria-label={t('yourMessage')}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {t('cancel')}
              </Button>
              <Button type="submit" className="bg-red-600 hover:bg-red-700" disabled={busy}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                <Flag className="mr-1.5 h-4 w-4" /> {t('reportSend')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// Tarjeta de producto con control para agregar al carrito (o ajustar la
// cantidad si ya está agregado). La cantidad nunca supera el stock que el
// dueño definió; si no definió stock, el producto es único (máximo 1).
// Cada producto se muestra y cobra en SU propia moneda y, si el dueño definió
// venta mayorista, al llegar a la cantidad N el precio por unidad baja y se
// avisa al comprador con una notificación y el precio tachado en el carrito.
// Tocar la foto (o el nombre) abre la ficha del producto: foto grande,
// descripción completa, valoración por estrellas y la foto ampliada a
// pantalla completa al volver a tocarla.
function ProductCard({
  product,
  fallbackCurrency,
  qty,
  onAdd,
  onSetQty,
}: {
  product: Product
  fallbackCurrency: string
  qty: number
  onAdd: (item: { productId: string; name: string; price: number; currency: string }, qty?: number, max?: number) => void
  onSetQty: (productId: string, qty: number, max?: number) => void
}) {
  const { lang, t } = useLang()
  const { toast } = useToast()
  const name = pick(lang, product.name, product.nameEn)
  const currency = product.currency || fallbackCurrency
  const inCart = qty > 0
  const maxQty = Math.max(1, product.stock ?? 1)
  const atMax = qty >= maxQty
  const soldOut = product.stock === 0
  const remaining = Math.max(0, maxQty - qty)

  // Estado local de la valoración del producto: se actualiza al valorar desde
  // la ficha para que las estrellas de la tarjeta queden al día sin recargar.
  const [detailOpen, setDetailOpen] = useState(false)
  const [rating, setRating] = useState(product.rating ?? 0)
  const [ratingCount, setRatingCount] = useState(product.ratingCount ?? 0)

  // Configuración mayorista del producto (cantidad N y precio por unidad)
  const wsQty = product.wholesaleQty
  const wsPrice = product.wholesalePrice
  const hasWholesale = wsQty != null && wsPrice != null

  // Precio unitario mostrado: el mayorista cuando la cantidad (actual o la
  // primera unidad a agregar) alcanza el umbral; si no, el normal.
  const displayQty = Math.max(qty, 1)
  const unit = unitPriceFor(product, displayQty)
  const wholesaleNow = isWholesaleApplied(product, displayQty)

  // Aviso al alcanzar el umbral mayorista: el precio cambió por la compra
  function notifyWholesale(nextQty: number, prevQty: number) {
    if (!hasWholesale || wsQty == null || wsPrice == null) return
    if (prevQty < wsQty && nextQty >= wsQty) {
      toast({
        title: t('wholesaleAppliedTitle'),
        description: fillTemplate(t('wholesaleAppliedDesc'), {
          qty: wsQty,
          name,
          old: formatPrice(product.price, currency),
          new: formatPrice(wsPrice, currency),
        }),
      })
    }
  }

  function changeQty(next: number) {
    const capped = Math.min(Math.max(1, next), maxQty)
    notifyWholesale(capped, qty)
    onSetQty(product.id, capped, maxQty)
  }

  function addOne() {
    notifyWholesale(Math.min(qty + 1, maxQty), qty)
    onAdd({ productId: product.id, name, price: product.price, currency }, 1, maxQty)
  }

  // Texto de disponibilidad según el estado
  const stockHint = soldOut
    ? t('stockSoldOut')
    : maxQty === 1
      ? t('stockUnique')
      : inCart
        ? (remaining > 0 ? `${t('stockRemaining')}: ${remaining}` : t('stockMaxReached'))
        : `${t('stockAvailableLabel')}: ${maxQty}`

  // Pista de venta mayorista: cuántas unidades faltan (o si ya está aplicado)
  const wholesaleHint = !soldOut && hasWholesale ? (
    wholesaleNow
      ? fillTemplate(t('wholesaleTierHint'), {
          qty: wsQty as number,
          price: formatPrice(wsPrice as number, currency),
        })
      : fillTemplate(t('wholesaleMoreNeeded'), {
          qty: Math.max(0, (wsQty as number) - qty),
          price: formatPrice(wsPrice as number, currency),
        })
  ) : null

  return (
    <Card className="flex h-full flex-col overflow-hidden transition-shadow hover:shadow-md">
      {/* La foto abre la ficha del producto (foto grande + descripción completa) */}
      <button
        type="button"
        className="group relative block aspect-[16/10] w-full overflow-hidden bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        onClick={() => setDetailOpen(true)}
        aria-label={`${name} — ${t('productDetails')}`}
      >
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <Package className="h-8 w-8" />
          </div>
        )}
        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
          <ZoomIn className="h-3.5 w-3.5" /> {t('productDetails')}
        </span>
      </button>
      <CardContent className="flex flex-1 flex-col space-y-1 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold leading-snug">
            <button
              type="button"
              className="text-left transition-colors hover:text-amber-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              onClick={() => setDetailOpen(true)}
            >
              {name}
            </button>
          </h3>
          <span className="whitespace-nowrap font-bold text-amber-600">{formatPrice(unit, currency)}</span>
        </div>
        {/* Estrellas del producto: la media de los visitantes y cuántos valoraron */}
        {(ratingCount > 0 || (rating ?? 0) > 0) && (
          <div className="flex items-center">
            <Stars value={rating} count={ratingCount} />
          </div>
        )}
        {pick(lang, product.description, product.descriptionEn) && (
          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {pick(lang, product.description, product.descriptionEn)}
          </p>
        )}
        {wholesaleHint && (
          <p className="text-[11px] font-medium leading-tight text-emerald-600 dark:text-emerald-400">
            {wholesaleHint}
          </p>
        )}
        {/* Agregar al carrito / ajustar cantidad, con tope de stock */}
        <div className="flex items-center justify-between gap-2 pt-2 mt-auto">
          <span className="text-xs text-muted-foreground">{stockHint}</span>
          {inCart ? (
            <div
              className="flex items-center gap-1 rounded-full border border-amber-500/60 bg-amber-500/10 p-1"
              aria-label={`${name} — ${t('cartQtyLabel')}`}
            >
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 rounded-full hover:bg-amber-500/20"
                onClick={() => changeQty(qty - 1)}
                aria-label={t('cartDecrease')}
              >
                <Minus className="h-4 w-4" />
              </Button>
              <span className="min-w-6 text-center text-sm font-bold text-amber-700 dark:text-amber-400">{qty}</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 rounded-full hover:bg-amber-500/20"
                onClick={() => changeQty(qty + 1)}
                disabled={atMax}
                aria-label={atMax ? t('stockMaxReached') : t('cartIncrease')}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          ) : soldOut ? (
            <Button size="sm" variant="outline" disabled className="opacity-60">
              {t('stockSoldOut')}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="border-amber-600 font-semibold text-amber-700 hover:bg-amber-500 hover:text-white dark:border-amber-500 dark:text-amber-400 dark:hover:bg-amber-500 dark:hover:text-white"
              onClick={addOne}
            >
              <Plus className="mr-1 h-4 w-4" /> {t('addToCart')}
            </Button>
          )}
        </div>
      </CardContent>

      {/* Ficha del producto: foto grande, descripción completa y valoración */}
      <ProductDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        product={product}
        name={name}
        currency={currency}
        qty={qty}
        atMax={atMax}
        soldOut={!!soldOut}
        unit={unit}
        stockHint={stockHint}
        wholesaleHint={wholesaleHint}
        onAddOne={addOne}
        onChangeQty={changeQty}
        rating={rating}
        ratingCount={ratingCount}
        onRated={(r, c) => {
          setRating(r)
          setRatingCount(c)
        }}
      />
    </Card>
  )
}

// ---------- Ficha del producto ----------
// Diálogo con la vista ampliada del producto: foto grande (tocarla de nuevo
// la abre a pantalla completa), descripción completa, precio con su moneda,
// disponibilidad, oferta mayorista, controles del carrito y valoración por
// estrellas. Valorar recalcula la media y ordena el catálogo.
function ProductDetailDialog({
  open,
  onOpenChange,
  product,
  name,
  currency,
  qty,
  atMax,
  soldOut,
  unit,
  stockHint,
  wholesaleHint,
  onAddOne,
  onChangeQty,
  rating,
  ratingCount,
  onRated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  product: Product
  name: string
  currency: string
  qty: number
  atMax: boolean
  soldOut: boolean
  unit: number
  stockHint: string
  wholesaleHint: string | null
  onAddOne: () => void
  onChangeQty: (next: number) => void
  rating: number
  ratingCount: number
  onRated: (rating: number, ratingCount: number) => void
}) {
  const { lang, t } = useLang()
  const { toast } = useToast()
  const [zoom, setZoom] = useState(false)
  const [myStars, setMyStars] = useState(0)
  const [busy, setBusy] = useState(false)
  const inCart = qty > 0
  const description = pick(lang, product.description, product.descriptionEn)

  async function rate(stars: number) {
    if (busy) return
    setBusy(true)
    setMyStars(stars)
    try {
      const res = await fetch(`/api/public/products/${product.id}/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stars }),
      })
      const json = (await res.json().catch(() => ({}))) as { rating?: number; ratingCount?: number }
      if (!res.ok) throw new Error('rate_failed')
      onRated(json.rating ?? rating, json.ratingCount ?? ratingCount)
      toast({ description: t('productRateThanks') })
    } catch {
      setMyStars(0)
      toast({ description: t('rateError'), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setZoom(false)
        onOpenChange(o)
      }}
    >
      {/* La X de cierre se destaca sobre la foto. block: el grid base de
          DialogContent comprime la fila de la foto (min-content 0) y la foto
          terminaría tapando el contenido inferior; en flujo normal todo
          queda apilado y el diálogo entero hace scroll. */}
      <DialogContent className="block max-h-[90vh] gap-0 overflow-y-auto p-0 sm:max-w-lg [&>button]:rounded-full [&>button]:bg-black/60 [&>button]:p-1.5 [&>button]:text-white [&>button]:opacity-100">
        {/* Foto grande: tocarla la amplia a pantalla completa. El tope de 45vh
            deja a la vista el principio de los detalles en pantallas bajas. */}
        <div className="relative aspect-square max-h-[45vh] w-full overflow-hidden bg-muted">
          {product.imageUrl ? (
            <button
              type="button"
              className="block h-full w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500"
              onClick={() => setZoom(true)}
              aria-label={t('productDetailHint')}
            >
              <img src={product.imageUrl} alt={name} className="h-full w-full object-contain" />
            </button>
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              <Package className="h-12 w-12" />
            </div>
          )}
          {product.imageUrl && (
            <span className="pointer-events-none absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur">
              <ZoomIn className="h-3.5 w-3.5" /> {t('productDetailHint')}
            </span>
          )}
        </div>

        <div className="space-y-4 p-5">
          {/* Nombre + precio en la moneda del producto */}
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg font-bold leading-snug">{name}</h2>
            <span className="whitespace-nowrap text-lg font-bold text-amber-600">{formatPrice(unit, currency)}</span>
          </div>

          {/* Estrellas: media recibida + widget para valorar (1-5) */}
          <div className="rounded-lg border bg-muted/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">{t('productRateTitle')}</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">{t('productRateHint')}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <Stars value={rating} count={ratingCount} />
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <div className="flex" role="radiogroup" aria-label={t('productRateTitle')}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={myStars === n}
                    aria-label={`${n}/5`}
                    disabled={busy}
                    className="p-0.5 transition-transform hover:scale-110 disabled:opacity-60"
                    onClick={() => void rate(n)}
                  >
                    <Star
                      className={
                        'h-6 w-6 transition-colors ' +
                        (n <= myStars
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-muted-foreground/50 hover:fill-amber-200 hover:text-amber-300')
                      }
                    />
                  </button>
                ))}
              </div>
              {myStars > 0 && <Check className="h-4 w-4 text-emerald-600" aria-hidden />}
              {ratingCount === 0 && myStars === 0 && (
                <span className="text-xs text-muted-foreground">{t('productNoRating')}</span>
              )}
            </div>
          </div>

          {/* Descripción completa */}
          {description && (
            <div>
              <h3 className="text-sm font-semibold">{t('productDescriptionTitle')}</h3>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-foreground/90">{description}</p>
            </div>
          )}

          {/* Disponibilidad + oferta mayorista */}
          <div className="space-y-1 text-sm">
            <p className="text-muted-foreground">{stockHint}</p>
            {wholesaleHint && (
              <p className="font-medium text-emerald-600 dark:text-emerald-400">{wholesaleHint}</p>
            )}
          </div>

          {/* Agregar al carrito / ajustar cantidad (misma lógica que la tarjeta) */}
          <div className="flex items-center justify-between gap-3 border-t pt-4">
            {inCart ? (
              <>
                <span className="text-sm font-bold text-amber-700 dark:text-amber-400">
                  {qty} × {formatPrice(unit, currency)}
                </span>
                <div
                  className="flex items-center gap-1 rounded-full border border-amber-500/60 bg-amber-500/10 p-1"
                  aria-label={`${name} — ${t('cartQtyLabel')}`}
                >
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-full hover:bg-amber-500/20"
                    onClick={() => onChangeQty(qty - 1)}
                    aria-label={t('cartDecrease')}
                  >
                    <Minus className="h-4 w-4" />
                  </Button>
                  <span className="min-w-6 text-center text-sm font-bold text-amber-700 dark:text-amber-400">{qty}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-full hover:bg-amber-500/20"
                    onClick={() => onChangeQty(qty + 1)}
                    disabled={atMax}
                    aria-label={atMax ? t('stockMaxReached') : t('cartIncrease')}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </>
            ) : soldOut ? (
              <>
                <span className="text-sm text-muted-foreground">{stockHint}</span>
                <Button variant="outline" disabled className="opacity-60">
                  {t('stockSoldOut')}
                </Button>
              </>
            ) : (
              <>
                <span className="text-sm text-muted-foreground">{stockHint}</span>
                <Button
                  className="bg-amber-500 font-semibold text-white hover:bg-amber-600"
                  onClick={onAddOne}
                >
                  <Plus className="mr-1.5 h-4 w-4" /> {t('addToCart')}
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Foto ampliada a pantalla completa: tocar en cualquier parte la cierra */}
        {zoom && product.imageUrl && (
          <ProductZoom url={product.imageUrl} alt={name} onClose={() => setZoom(false)} />
        )}
      </DialogContent>
    </Dialog>
  )
}

// ---------- Foto ampliada (lightbox) ----------
// Capa a pantalla completa sobre el diálogo de la ficha: la foto se muestra
// lo más grande posible y se cierra tocando en cualquier parte, con la X o
// con la tecla Escape. Se monta en un portal sobre document.body porque el
// DialogContent de Radix lleva un transform y un "fixed" dentro de un
// ancestro transformado no cubriría toda la pantalla.
function ProductZoom({ url, alt, onClose }: { url: string; alt: string; onClose: () => void }) {
  const { t } = useLang()

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('productZoomClose')}
    >
      <img
        src={url}
        alt={alt}
        className="max-h-full max-w-full object-contain"
        onClick={(e) => e.stopPropagation()}
      />
      <Button
        variant="secondary"
        size="icon"
        className="absolute right-4 top-4"
        onClick={onClose}
        aria-label={t('productZoomClose')}
      >
        <X className="h-5 w-5" />
      </Button>
    </div>,
    document.body,
  )
}
