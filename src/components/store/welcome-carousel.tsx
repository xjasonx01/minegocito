'use client'

import { useCallback, useState, useSyncExternalStore } from 'react'
import {
  CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, PartyPopper,
  Search, ShoppingBag, Sparkles, Store,
} from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { useLang } from '@/lib/lang-context'
import { cn } from '@/lib/utils'
import type { Lang } from '@/lib/i18n'

// Preferencia «No volver a mostrar» (localStorage): si existe, la ventana de
// bienvenida no se vuelve a abrir en ninguna entrada futura a la aplicación.
const STORAGE_KEY = 'mg_welcome_hide'

// Lectura de la preferencia con useSyncExternalStore (mismo patrón que
// lang-context): se lee una vez al montar, sin setState en efectos y sin
// desajustes de hidratación.
let cachedVisible: boolean | null = null

function subscribeVisible(): () => void {
  return () => {}
}

function getVisibleSnapshot(): boolean {
  if (cachedVisible === null) {
    try {
      cachedVisible = window.localStorage.getItem(STORAGE_KEY) !== '1'
    } catch {
      // Sin almacenamiento disponible: se comporta como primera visita.
      cachedVisible = true
    }
  }
  return cachedVisible
}

function getServerVisibleSnapshot(): boolean {
  return false
}

// ---------- Textos del recorrido de bienvenida (ES/EN) ----------
type SlideCopy = {
  title: string
  text: string
  bullets: string[]
}

type WelcomeDict = {
  skip: string
  next: string
  back: string
  start: string
  dontShow: string
  stepOf: string // con {n} y {t}
  badges: { all: string; visitors: string; owners: string }
  slides: SlideCopy[]
}

const DICTS: Record<Lang, WelcomeDict> = {
  es: {
    skip: 'Omitir',
    next: 'Siguiente',
    back: 'Atrás',
    start: '¡Empezar!',
    dontShow: 'No volver a mostrar',
    stepOf: 'Paso {n} de {t}',
    badges: {
      all: 'Para todos',
      visitors: 'Para visitantes',
      owners: 'Para dueños de negocios',
    },
    slides: [
      {
        title: 'Bienvenido a {name}',
        text: 'Descubre negocios de tu zona, mira sus catálogos y compra sin complicaciones. Este pequeño recorrido te muestra todo lo que puedes hacer.',
        bullets: [
          'Explora el directorio y busca lo que necesites',
          'Mira catálogos con fotos y precios reales',
          'Contacta y compra directo, sin registros',
        ],
      },
      {
        title: 'Descubre negocios cerca de ti',
        text: 'Busca por nombre o producto y filtra por categoría, provincia y municipio para encontrar exactamente lo que buscas.',
        bullets: [
          'Buscador con filtros por zona y categoría',
          'Fichas con fotos, horario y ubicación en el mapa',
          'Valoraciones de otros usuarios para ayudarte a decidir',
        ],
      },
      {
        title: 'Compra fácil y directo',
        text: 'Cada negocio tiene su catálogo digital: agrega productos a tu pedido y envíalo por WhatsApp al dueño, que te responde para coordinar la entrega y el pago.',
        bullets: [
          'Catálogo con precios en CUP, USD o EUR',
          'Arma tu pedido con el carrito y envíalo por WhatsApp',
          'Contacto directo: WhatsApp, llamada o Telegram',
        ],
      },
      {
        title: 'Publica tu negocio',
        text: '¿Tienes un negocito? Créalo con su catálogo, fotos, precios, horarios, contactos y ubicación en el mapa, y aparecerá visible para todos los visitantes.',
        bullets: [
          'Tu ficha con catálogo digital y fotos',
          'Ubicación en el mapa y horarios',
          'Contacto directo con tus clientes',
        ],
      },
      {
        title: 'Vende y gestiona desde tu panel',
        text: 'El panel del dueño te deja editar tu negocio y tu catálogo, controlar el stock de cada producto, recibir pedidos y ver las valoraciones de tus clientes.',
        bullets: [
          'Edita tu información cuando quieras',
          'Controla stock, precios y venta mayorista',
          'Recibe pedidos y valoraciones en tu bandeja',
        ],
      },
      {
        title: '¡Listo para empezar!',
        text: 'Eso es todo: explora el directorio, encuentra lo que necesitas o publica tu negocito. ¡Que disfrutes {name}!',
        bullets: [
          'Explora y compra en el directorio',
          'Publica tu negocio y empieza a vender',
        ],
      },
    ],
  },
  en: {
    skip: 'Skip',
    next: 'Next',
    back: 'Back',
    start: "Let's go!",
    dontShow: "Don't show again",
    stepOf: 'Step {n} of {t}',
    badges: {
      all: 'For everyone',
      visitors: 'For visitors',
      owners: 'For business owners',
    },
    slides: [
      {
        title: 'Welcome to {name}',
        text: 'Discover local businesses, browse their catalogs and buy without hassle. This quick tour shows you everything you can do.',
        bullets: [
          'Explore the directory and find what you need',
          'Browse catalogs with real photos and prices',
          'Contact and buy directly, no sign-ups',
        ],
      },
      {
        title: 'Discover businesses near you',
        text: 'Search by name or product and filter by category, province and municipality to find exactly what you are looking for.',
        bullets: [
          'Search with zone and category filters',
          'Listings with photos, hours and map location',
          'Ratings from other users help you decide',
        ],
      },
      {
        title: 'Easy, direct shopping',
        text: 'Every business has its own digital catalog: add products to your order and send it to the owner via WhatsApp; they will reply to arrange delivery and payment.',
        bullets: [
          'Catalog with prices in CUP, USD or EUR',
          'Build your order with the cart and send it via WhatsApp',
          'Direct contact: WhatsApp, phone call or Telegram',
        ],
      },
      {
        title: 'List your business',
        text: 'Got a little business? Create it with its catalog, photos, prices, hours, contacts and map location, and it becomes visible to every visitor.',
        bullets: [
          'Your listing with a digital catalog and photos',
          'Map location and opening hours',
          'Direct contact with your customers',
        ],
      },
      {
        title: 'Sell and manage from your panel',
        text: "The owner panel lets you edit your business and catalog, control each product's stock, receive orders and see your customers' ratings.",
        bullets: [
          'Edit your information anytime',
          'Manage stock, prices and wholesale sales',
          'Receive orders and ratings in your inbox',
        ],
      },
      {
        title: 'Ready to get started!',
        text: "That's it: explore the directory, find what you need or list your business. Enjoy {name}!",
        bullets: [
          'Explore and buy from the directory',
          'List your business and start selling',
        ],
      },
    ],
  },
}

// Icono y público de cada diapositiva (mismo orden que DICTS[lang].slides).
const SLIDE_ICONS = [Sparkles, Search, ShoppingBag, Store, ClipboardList, PartyPopper] as const
const SLIDE_BADGES = ['all', 'visitors', 'visitors', 'owners', 'owners', 'all'] as const

// Sustituye marcadores {clave} en los textos (p. ej. el nombre del sitio).
function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''))
}

export function WelcomeCarousel({ siteName = 'Minegocito' }: { siteName?: string }) {
  const { lang } = useLang()
  const d = DICTS[lang]
  const total = SLIDE_ICONS.length

  const [dismissed, setDismissed] = useState(false)
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState<1 | -1>(1)
  const [dontShow, setDontShow] = useState(false)

  // ¿Toca mostrar la ventana en esta entrada? Se abre en cada visita salvo
  // que el visitante marcara «No volver a mostrar» en una visita anterior.
  const canShow = useSyncExternalStore(subscribeVisible, getVisibleSnapshot, getServerVisibleSnapshot)
  const open = canShow && !dismissed

  // Único punto de cierre (Omitir, ESC, fondo o terminar): si la casilla está
  // marcada, la preferencia se guarda antes de cerrar y no se vuelve a abrir.
  const close = useCallback(() => {
    if (dontShow) {
      try {
        window.localStorage.setItem(STORAGE_KEY, '1')
      } catch {
        /* almacenamiento no disponible */
      }
      cachedVisible = false
    }
    setDismissed(true)
  }, [dontShow])

  // Avanza o retrocede; guarda la dirección para animar el deslizamiento.
  const go = useCallback(
    (n: number) => {
      setDir(n > step ? 1 : -1)
      setStep(n)
    },
    [step],
  )

  const copy = d.slides[step]
  const Icon = SLIDE_ICONS[step]
  const badgeLabel = d.badges[SLIDE_BADGES[step]]
  const isLast = step === total - 1

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Toda vía de cierre (Omitir, ESC, clic en el fondo) pasa por aquí.
        if (!next) close()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="w-full max-w-[calc(100%-2rem)] gap-0 rounded-2xl p-5 sm:max-w-md"
      >
        <div className="flex flex-col">
          {/* Progreso: puntos saltables + «Paso n de t» */}
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-1.5">
              {Array.from({ length: total }).map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={fmt(d.stepOf, { n: i + 1, t: total })}
                  aria-current={i === step}
                  className={cn(
                    'h-2 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500',
                    i === step ? 'w-5 bg-amber-600' : 'w-2 bg-muted-foreground/30 hover:bg-muted-foreground/50',
                  )}
                />
              ))}
            </div>
            <span className="text-xs text-muted-foreground" aria-hidden>
              {fmt(d.stepOf, { n: step + 1, t: total })}
            </span>
          </div>

          {/* Diapositiva actual (key=step reinicia la animación de entrada) */}
          <div
            key={step}
            className={cn(
              'mt-4 flex flex-col items-center text-center animate-in fade-in duration-300',
              dir === 1 ? 'slide-in-from-right-4' : 'slide-in-from-left-4',
            )}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm">
              <Icon className="h-7 w-7" />
            </div>
            <span className="mt-3 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-400">
              {badgeLabel}
            </span>
            <DialogTitle className="mt-2 text-xl font-extrabold tracking-tight">
              {fmt(copy.title, { name: siteName })}
            </DialogTitle>
            <DialogDescription className="mt-1.5 text-sm leading-relaxed">
              {copy.text}
            </DialogDescription>
            <ul className="mt-4 w-full space-y-2 text-left">
              {copy.bullets.map((b) => (
                <li key={b} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Controles: casilla «No volver a mostrar» + Omitir / Atrás / Siguiente */}
          <div className="mt-5 flex flex-col gap-3 border-t pt-4">
            <label className="flex cursor-pointer select-none items-center justify-center gap-2 text-sm text-muted-foreground">
              <Checkbox
                checked={dontShow}
                onCheckedChange={(v) => setDontShow(v === true)}
                aria-label={d.dontShow}
              />
              {d.dontShow}
            </label>
            <div className="flex items-center justify-between gap-2">
              <Button variant="ghost" className="text-muted-foreground" onClick={close}>
                {d.skip}
              </Button>
              <div className="flex items-center gap-2">
                {step > 0 && (
                  <Button variant="outline" onClick={() => go(step - 1)}>
                    <ChevronLeft className="h-4 w-4" /> {d.back}
                  </Button>
                )}
                <Button
                  className="bg-amber-600 hover:bg-amber-700"
                  onClick={() => (isLast ? close() : go(step + 1))}
                >
                  {isLast ? (
                    d.start
                  ) : (
                    <>
                      {d.next} <ChevronRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
