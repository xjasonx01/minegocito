import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeed } from '@/lib/ensure-seed'
import { guard } from '@/lib/admin-api'

export const dynamic = 'force-dynamic'

// Datos completos para el panel (incluye inactivos y mensajes)
export async function GET() {
  const g = await guard()
  if (g instanceof NextResponse) return g
  await ensureSeed()

  const [settingsRows, categories, provinces, businesses, messages, reports, reportGroups] = await Promise.all([
    db.setting.findMany(),
    db.category.findMany({ orderBy: { sortOrder: 'asc' } }),
    db.province.findMany({
      orderBy: { sortOrder: 'asc' },
      include: { municipalities: { orderBy: { sortOrder: 'asc' } } },
    }),
    db.business.findMany({
      orderBy: { sortOrder: 'asc' },
      include: { category: true, municipality: { include: { province: true } }, products: { orderBy: { sortOrder: 'asc' } }, _count: { select: { ratings: true } } },
    }),
    db.contactMessage.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
    // Reportes de estafa de los visitantes, con el negocio reportado.
    db.businessReport.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { business: { select: { id: true, slug: true, name: true, active: true } } },
    }),
    // Reportes pendientes por negocio, para la alerta en la pestaña Negocios.
    db.businessReport.groupBy({ by: ['businessId'], where: { status: 'pendiente' }, _count: { _all: true } }),
  ])

  const settings: Record<string, string> = {}
  for (const row of settingsRows) settings[row.key] = row.value

  const businessesWithCount = businesses.map((b) => ({
    ...b,
    ratingCount: b._count.ratings,
  }))
  const reportCounts: Record<string, number> = {}
  for (const g of reportGroups) reportCounts[g.businessId] = g._count._all

  return NextResponse.json({ settings, categories, provinces, businesses: businessesWithCount, messages, reports, reportCounts })
}
