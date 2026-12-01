import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeed } from '@/lib/ensure-seed'
import { resolveVisitor, setVisitorCookie } from '@/lib/visitor'

export const dynamic = 'force-dynamic'

// Valoración de un producto por un visitante (1-5 estrellas). Sin cuenta: el
// visitante se identifica con la misma cookie anónima de las valoraciones de
// negocios y puede cambiar su nota. Cada valoración recalcula la media del
// producto, que ordena el catálogo del negocio (los mejor valorados aparecen
// primero en la ficha).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const body = await req.json()
    const stars = Math.round(Number(body.stars))
    if (!(stars >= 1 && stars <= 5)) {
      return NextResponse.json({ error: 'bad_stars' }, { status: 400 })
    }
    await ensureSeed()

    const product = await db.product.findUnique({
      where: { id },
      select: { id: true, active: true, business: { select: { active: true } } },
    })
    if (!product || !product.active || !product.business.active) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 })
    }

    const { visitorId, isNew } = resolveVisitor(req)

    // Una valoración por visitante y producto: si ya existía, se actualiza.
    await db.productRating.upsert({
      where: { productId_visitorId: { productId: product.id, visitorId } },
      update: { stars },
      create: { productId: product.id, visitorId, stars },
    })

    // Media y total de valoraciones del producto tras sumar (o actualizar) esta.
    const agg = await db.productRating.aggregate({
      where: { productId: product.id },
      _avg: { stars: true },
      _count: { _all: true },
    })
    const rating = Math.round((agg._avg.stars ?? 0) * 10) / 10
    const ratingCount = agg._count._all
    await db.product.update({ where: { id: product.id }, data: { rating } })

    const res = NextResponse.json({ ok: true, rating, ratingCount })
    if (isNew) setVisitorCookie(res, visitorId)
    return res
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
}
