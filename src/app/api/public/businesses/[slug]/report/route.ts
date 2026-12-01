import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeed } from '@/lib/ensure-seed'
import { resolveVisitor, setVisitorCookie } from '@/lib/visitor'

export const dynamic = 'force-dynamic'

// Reporte de estafa: el visitante explica al desarrollador por qué considera
// una estafa el negocio. El reporte llega al panel del desarrollador
// (#/desarrollador → Reportes) para evaluar si eliminar el negocio.
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  try {
    const body = await req.json()
    const message = String(body.message || '').trim().slice(0, 2000)
    if (!message) {
      return NextResponse.json({ error: 'missing_fields' }, { status: 400 })
    }
    await ensureSeed()

    const business = await db.business.findUnique({ where: { slug }, select: { id: true, active: true } })
    if (!business || !business.active) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 })
    }

    const { visitorId, isNew } = resolveVisitor(req)

    // Un mismo visitante no acumula reportes repetidos del mismo negocio
    // mientras el anterior siga pendiente de revisión.
    const duplicate = await db.businessReport.findFirst({
      where: { businessId: business.id, visitorId, status: 'pendiente' },
      select: { id: true },
    })
    if (duplicate) {
      return NextResponse.json({ error: 'already_reported' }, { status: 409 })
    }

    await db.businessReport.create({ data: { businessId: business.id, visitorId, message } })

    const res = NextResponse.json({ ok: true })
    if (isNew) setVisitorCookie(res, visitorId)
    return res
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
}
