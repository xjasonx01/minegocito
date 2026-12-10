'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  UtensilsCrossed, Coffee, Croissant, Pizza, Shirt, Scissors, Hammer, PawPrint,
  IceCreamCone, Gift, Store, Star, MapPin, Truck, Crown, Phone, Clock, Package,
  BedDouble, CarTaxiFront, Cpu, Armchair, Wrench, PartyPopper, MessageCircle, Send,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLang } from '@/lib/lang-context'
import { formatPrice, formatTotalsByCurrency, pick, type Business } from '@/components/store/types'

// ---------- Iconos de categoría ----------
export const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  UtensilsCrossed, Coffee, Croissant, Pizza, Shirt, Scissors, Hammer, PawPrint,
  IceCreamCone, Gift, BedDouble, CarTaxiFront, Cpu, Armchair, Wrench, PartyPopper, Store,
}

export function CategoryIcon({ icon, className }: { icon: string | null; className?: string }) {
  const Cmp = (icon && CATEGORY_ICONS[icon]) || Store
  return <Cmp className={className} />
}

// ---------- Estrellas de valoración ----------
// count = valoraciones de visitantes recibidas; se muestra junto a la media.
export function Stars({ value, count, className = '' }: { value: number; count?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${className}`} aria-label={`${value}/5`}>
      <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
      <span className="text-sm font-medium">{value.toFixed(1)}</span>
      {typeof count === 'number' && count > 0 && (
        <span className="text-xs text-muted-foreground">({count})</span>
      )}
    </span>
  )
}

// ---------- Router por hash (todo vive en la ruta /) ----------
export type Route =
  | { view: 'home' }
  | { view: 'list' }
  | { view: 'business'; slug: string }
  | { view: 'join' }
  | { view: 'owner' }
  | { view: 'dev' } // ruta privada del desarrollador, sin enlace visible en el sitio

export function parseHash(hash: string): Route {
  const h = hash.replace(/^#/, '')
  if (h.startsWith('/negocio/')) return { view: 'business', slug: decodeURIComponent(h.slice('/negocio/'.length)) }
  if (h.startsWith('/negocios')) return { view: 'list' }
  if (h.startsWith('/publicar')) return { view: 'join' }
  if (h.startsWith('/panel')) return { view: 'owner' }
  if (h.startsWith('/desarrollador')) return { view: 'dev' }
  return { view: 'home' }
}

export function navigate(route: Route) {
  if (route.view === 'home') window.location.hash = '/'
  else if (route.view === 'list') window.location.hash = '/negocios'
  else if (route.view === 'join') window.location.hash = '/publicar'
  else if (route.view === 'owner') window.location.hash = '/panel'
  else if (route.view === 'dev') window.location.hash = '/desarrollador'
  else window.location.hash = `/negocio/${encodeURIComponent(route.slug)}`
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(typeof window === 'undefined' ? '' : window.location.hash))
  const onChange = useCallback(() => {
    setRoute(parseHash(window.location.hash))
    window.scrollTo({ top: 0 })
  }, [])
  useEffect(() => {
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [onChange])
  return route
}

// ---------- Tarjeta de negocio ----------
export function BusinessCard({ business, onOpen }: { business: Business; onOpen: (slug: string) => void }) {
  const { lang, t } = useLang()
  // Cada producto puede venderse en su propia moneda: se muestra un "desde"
  // por cada moneda presente en el catálogo (Ej.: Desde: $500 CUP + $2 USD).
  const minByCurrency: Record<string, number> = {}
  for (const p of business.products) {
    const cur = p.currency || business.currency
    if (minByCurrency[cur] == null || p.price < minByCurrency[cur]) minByCurrency[cur] = p.price
  }
  const hasPrices = Object.keys(minByCurrency).length > 0
  return (
    <button
      type="button"
      onClick={() => onOpen(business.slug)}
      className="group w-full overflow-hidden rounded-xl border bg-card text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
      aria-label={business.name}
    >
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-muted">
        {business.coverUrl ? (
           
          <img
            src={business.coverUrl}
            alt={business.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <Store className="h-10 w-10" />
          </div>
        )}
        {business.featured && (
          <Badge className="absolute left-2 top-2 bg-amber-500 text-white hover:bg-amber-500">
            <Crown className="mr-1 h-3 w-3" /> {t('featured')}
          </Badge>
        )}
        {business.delivery && (
          <Badge className="absolute right-2 top-2 bg-emerald-600 text-white hover:bg-emerald-600">
            <Truck className="mr-1 h-3 w-3" /> {t('delivery')}
          </Badge>
        )}
      </div>
      <div className="space-y-1.5 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-1 font-semibold group-hover:text-amber-600">{pick(lang, business.name, business.nameEn)}</h3>
          <Stars value={business.rating} count={business.ratingCount} />
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <CategoryIcon icon={business.category.icon} className="h-3.5 w-3.5 text-amber-600" />
            {pick(lang, business.category.name, business.category.nameEn)}
          </span>
          <span aria-hidden>·</span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5" />
            {pick(lang, business.municipality.name, business.municipality.nameEn)}, {pick(lang, business.municipality.province.name, business.municipality.province.nameEn)}
          </span>
        </div>
        <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Package className="h-3.5 w-3.5" />
            {business.products.length} {t('productsCount')}
          </span>
          {hasPrices && (
            <span className="font-medium text-foreground">
              {t('priceFrom')}: {formatTotalsByCurrency(minByCurrency)}
            </span>
          )}
        </div>
      </div>
    </button>
  )
}

// ---------- Botones de contacto ----------
export function ContactButtons({ business }: { business: Business }) {
  const { t } = useLang()
  const waNumber = business.whatsapp || (business.phone ? business.phone.replace(/[^0-9]/g, '') : '')
  const waText = encodeURIComponent(`Hola ${business.name}, escribo desde Minegocito`)
  return (
    <div className="flex flex-wrap gap-2">
      {waNumber && (
        <Button asChild className="bg-emerald-600 hover:bg-emerald-700">
          <a href={`https://wa.me/${waNumber}?text=${waText}`} target="_blank" rel="noopener noreferrer">
            <Phone className="mr-2 h-4 w-4" /> {t('whatsapp')}
          </a>
        </Button>
      )}
      {business.whatsappGroup && (
        <Button
          asChild
          variant="outline"
          className="border-emerald-600 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300"
        >
          <a href={business.whatsappGroup} target="_blank" rel="noopener noreferrer">
            <MessageCircle className="mr-2 h-4 w-4" /> {t('whatsappGroup')}
          </a>
        </Button>
      )}
      {business.phone && (
        <Button asChild variant="outline">
          <a href={`tel:${business.phone.replace(/\s/g, '')}`}>
            <Phone className="mr-2 h-4 w-4" /> {t('call')}
          </a>
        </Button>
      )}
      {business.telegramGroup && (
        <Button
          asChild
          variant="outline"
          className="border-sky-600 text-sky-700 hover:bg-sky-50 hover:text-sky-800 dark:text-sky-400 dark:hover:bg-sky-950/40 dark:hover:text-sky-300"
        >
          <a href={business.telegramGroup} target="_blank" rel="noopener noreferrer">
            <Send className="mr-2 h-4 w-4" /> {t('telegramGroup')}
          </a>
        </Button>
      )}
    </div>
  )
}

export function InfoRow({
  icon: Icon,
  label,
  value,
  href,
  external,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string
  href?: string
  external?: boolean
}) {
  return (
    <div className="flex items-start gap-3 text-sm">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
      <div className="min-w-0">
        <span className="block text-xs uppercase tracking-wide text-muted-foreground">{label}</span>
        {href ? (
          <a
            href={href}
            target={external ? '_blank' : undefined}
            rel={external ? 'noopener noreferrer' : undefined}
            className="break-all text-amber-700 hover:text-amber-800 hover:underline dark:text-amber-400 dark:hover:text-amber-300"
          >
            {value}
          </a>
        ) : (
          <span className="break-words">{value}</span>
        )}
      </div>
    </div>
  )
}

export { Clock }
