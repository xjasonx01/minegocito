import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeed } from '@/lib/ensure-seed'
import { resolveVisitor, setVisitorCookie } from '@/lib/visitor'

export const dynamic = 'force-dynamic'

// Valoración de un negocio por un visitante (1-5 estrellas). Sin cuenta: el
// visitante se identifica con una cookie anónima y puede cambiar su nota.
// Cada valoración recalcula la media del negocio, que define su posición en
// la página de inicio (los mejor rankeados aparecen primero).
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  try {
    const body = await req.json()
    const stars = Math.round(Number(body.stars))
    if (!(stars >= 1 && stars <= 5)) {
      return NextResponse.json({ error: 'bad_stars' }, { status: 400 })
    }
    await ensureSeed()

    const business = await db.business.findUnique({ where: { slug }, select: { id: true, active: true } })
    if (!business || !business.active) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 })
    }

    const { visitorId, isNew } = resolveVisitor(req)

    // Una valoración por visitante y negocio: si ya existía, se actualiza.
    await db.businessRating.upsert({
      where: { businessId_visitorId: { businessId: business.id, visitorId } },
      update: { stars },
      create: { businessId: business.id, visitorId, stars },
    })

    // Media y total de valoraciones del negocio tras sumar (o actualizar) esta.
    const agg = await db.businessRating.aggregate({
      where: { businessId: business.id },
      _avg: { stars: true },
      _count: { _all: true },
    })
    const rating = Math.round((agg._avg.stars ?? 0) * 10) / 10
    const ratingCount = agg._count._all
    await db.business.update({ where: { id: business.id }, data: { rating } })

    const res = NextResponse.json({ ok: true, rating, ratingCount })
    if (isNew) setVisitorCookie(res, visitorId)
    return res
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
}
