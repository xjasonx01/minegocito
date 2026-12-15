// Tipos compartidos entre el frontend y las respuestas de la API

export type Category = {
  id: string
  slug: string
  name: string
  nameEn: string | null
  icon: string | null
  sortOrder: number
  active: boolean
}

export type Municipality = {
  id: string
  slug: string
  name: string
  nameEn: string | null
  provinceId: string
  sortOrder: number
  active: boolean
}

export type Province = {
  id: string
  slug: string
  name: string
  nameEn: string | null
  sortOrder: number
  active: boolean
  municipalities: Municipality[]
}

// Municipio tal y como llega incrustado en un negocio (con su provincia,
// que a su vez no arrastra la lista completa de municipios)
export type BusinessMunicipality = Municipality & {
  province: Omit<Province, 'municipalities'>
}

export type Product = {
  id: string
  businessId: string
  name: string
  nameEn: string | null
  description: string | null
  descriptionEn: string | null
  price: number
  /** Moneda en la que se vende ESTE producto: CUP | USD | EUR */
  currency: string
  /** Stock disponible. null = producto único (se puede comprar 1 sola vez) */
  stock: number | null
  /** Cantidad mínima para activar el precio mayorista. null = sin mayorista */
  wholesaleQty: number | null
  /** Precio unitario mayorista. null = sin mayorista */
  wholesalePrice: number | null
  /** Media de las estrellas (1-5) que le dieron los visitantes. 0 = sin valorar */
  rating: number
  /** Valoraciones de visitantes recibidas (opcional por compatibilidad) */
  ratingCount?: number
  imageUrl: string | null
  sortOrder: number
  active: boolean
}

export type Business = {
  id: string
  slug: string
  name: string
  nameEn: string | null
  description: string
  descriptionEn: string | null
  categoryId: string
  municipalityId: string
  address: string | null
  phone: string | null
  whatsapp: string | null
  email: string | null
  website: string | null
  instagram: string | null
  facebook: string | null
  whatsappGroup: string | null
  telegramGroup: string | null
  hours: string | null
  coverUrl: string | null
  lat: number | null
  lng: number | null
  rating: number
  /** Valoraciones de visitantes recibidas (0 = aún sin valorar: rating inicial del directorio) */
  ratingCount?: number
  featured: boolean
  delivery: boolean
  /** Moneda por defecto para los productos NUEVOS del negocio: CUP | USD | EUR */
  currency: string
  active: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
  category: Category
  municipality: BusinessMunicipality
  products: Product[]
}

export type ContactMessage = {
  id: string
  name: string
  contact: string
  /** Teléfono (con WhatsApp) que dejó el aspirante a dueño para ser avisado */
  phone: string | null
  message: string
  kind: string
  read: boolean
  createdAt: string
}

export type PublicData = {
  settings: Record<string, string>
  categories: Category[]
  provinces: Province[]
  businesses: Business[]
}

// Reporte de estafa tal y como llega al panel del desarrollador (con el
// negocio reportado incrustado).
export type BusinessReportRow = {
  id: string
  businessId: string
  visitorId: string
  message: string
  /** pendiente | revisado */
  status: string
  createdAt: string
  business: {
    id: string
    slug: string
    name: string
    active: boolean
  }
}

export type AdminData = PublicData & {
  messages: ContactMessage[]
  /** Reportes de estafa, más recientes primero */
  reports: BusinessReportRow[]
  /** Reportes pendientes por negocio: { [businessId]: cantidad } */
  reportCounts: Record<string, number>
}

// Localización flexible del contenido
export function pick(lang: string, es: string | null | undefined, en: string | null | undefined): string {
  if (lang === 'en' && en) return en
  return es || ''
}

// Monedas admitidas para vender (el dueño la elige por producto; el negocio
// define cuál se usa por defecto para los productos nuevos)
export const CURRENCIES = ['CUP', 'USD', 'EUR'] as const
export type Currency = (typeof CURRENCIES)[number]

export function isCurrency(v: unknown): v is Currency {
  return typeof v === 'string' && (CURRENCIES as readonly string[]).includes(v)
}

// El símbolo $ es el mismo para CUP y USD, así que TODOS los importes llevan
// el código de la moneda después del monto: "$1.500 CUP" y "$30 USD" nunca se
// confunden. El euro ya se distingue solo con su símbolo ("25 €").
export function formatPrice(n: number, currency: string = 'CUP'): string {
  // Los decimales se muestran solo cuando importan: "$3 CUP" sigue igual,
  // pero un producto de 2.85 se ve "$2.85 USD" en vez de redondearse a "$3".
  // Se usa el punto como separador decimal, igual que el resto de la app.
  const negative = Number.isFinite(n) && n < 0
  const abs = Math.abs(n)
  const cents = Math.round(abs * 100) % 100
  let amount: string
  if (Number.isFinite(n) && cents !== 0) {
    const intPart = Math.trunc(abs).toLocaleString('es-ES').replace(/,/g, '.')
    amount = `${intPart}.${String(cents).padStart(2, '0')}`
  } else {
    amount = Math.round(abs).toLocaleString('es-ES').replace(/,/g, '.')
  }
  const prefix = negative ? '-' : ''
  switch (currency) {
    case 'USD':
      return `${prefix}$${amount} USD`
    case 'EUR':
      return `${prefix}${amount} €`
    default:
      return `${prefix}$${amount} CUP`
  }
}

/** Sustituye los {placeholders} de un texto de i18n por valores reales. */
export function fillTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, key: string) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : m,
  )
}

/** "$1.500 CUP + $45 USD": totales agrupados por moneda, para carritos con
 *  productos vendidos en monedas distintas. */
export function formatTotalsByCurrency(totals: Record<string, number>): string {
  return Object.entries(totals)
    .filter(([, n]) => n > 0)
    .map(([cur, n]) => formatPrice(n, cur))
    .join(' + ')
}
