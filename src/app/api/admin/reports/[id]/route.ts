import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard } from '@/lib/admin-api'

export const dynamic = 'force-dynamic'

// Marcar un reporte como revisado (el desarrollador evaluó el caso y decidió
// no eliminar el negocio).
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard()
  if (g instanceof NextResponse) return g
  const { id } = await params
  try {
    const body = await req.json()
    const status = body.status === 'pendiente' ? 'pendiente' : 'revisado'
    const report = await db.businessReport.update({ where: { id }, data: { status } })
    return NextResponse.json({ ok: true, report })
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
}

// Borrar el reporte sin tocar el negocio (si el negocio se elimina, sus
// reportes desaparecen en cascada).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard()
  if (g instanceof NextResponse) return g
  const { id } = await params
  try {
    await db.businessReport.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
}
