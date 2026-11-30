import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireOwnerWithBusiness } from '@/lib/owner-api'
import { normalizeWholesale } from '@/lib/pricing'

export const dynamic = 'force-dynamic'

// Monedas admitidas para vender (el dueño la elige en cada producto)
const VALID_CURRENCIES = ['CUP', 'USD', 'EUR']

// Stock opcional: null/vacío = producto único (se compra 1 sola vez);
// número >= 0 = unidades disponibles (0 = agotado, p. ej. tras vender la
// última unidad o escribir 0 a mano). Se normaliza aquí para que nunca
// llegue otro valor inválido a la base de datos.
function parseStock(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Math.round(Number(value))
  if (!Number.isFinite(n) || n < 0) return null
  return n
}

// Crear un producto en el catálogo del propio negocio del dueño
export async function POST(req: NextRequest) {
  const guard = await requireOwnerWithBusiness()
  if (guard instanceof NextResponse) return guard
  try {
    const body = await req.json()
    const name = String(body.name || '').trim().slice(0, 120)
    if (!name) {
      return NextResponse.json({ error: 'missing_fields' }, { status: 400 })
    }
    const price = Math.max(0, Number(body.price) || 0)
    // Moneda de ESTE producto: si no llega una válida, se usa la moneda por
    // defecto del negocio (la que el dueño definió al crear/editar su ficha).
    const business = await db.business.findUnique({
      where: { id: guard.businessId },
      select: { currency: true },
    })
    const currency = VALID_CURRENCIES.includes(String(body.currency))
      ? String(body.currency)
      : business?.currency || 'CUP'
    const count = await db.product.count({ where: { businessId: guard.businessId } })
    // Venta mayorista: cantidad y precio se normalizan juntos (ver pricing.ts)
    const ws = normalizeWholesale(body.wholesaleQty, body.wholesalePrice, price)
    const product = await db.product.create({
      data: {
        businessId: guard.businessId,
        name,
        description: String(body.description || '').trim().slice(0, 1000) || null,
        price,
        currency,
        stock: parseStock(body.stock),
        wholesaleQty: ws.wholesaleQty,
        wholesalePrice: ws.wholesalePrice,
        imageUrl: String(body.imageUrl || '').trim().slice(0, 500_000) || null,
        active: body.active !== false,
        sortOrder: Number(body.sortOrder) || count + 1,
      },
    })
    return NextResponse.json({ ok: true, product })
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
}
