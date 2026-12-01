import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeed } from '@/lib/ensure-seed'

export const dynamic = 'force-dynamic'

// Datos públicos para la tienda: ajustes, categorías, provincias con sus
// municipios, negocios activos con sus productos activos.
export async function GET() {
  await ensureSeed()

  const [settingsRows, categories, provinces, businesses] = await Promise.all([
    db.setting.findMany(),
    db.category.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' } }),
    db.province.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
      include: { municipalities: { where: { active: true }, orderBy: { sortOrder: 'asc' } } },
    }),
    db.business.findMany({
      where: { active: true },
      orderBy: [{ featured: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }],
      include: {
        category: true,
        municipality: { include: { province: true } },
        products: { where: { active: true }, orderBy: { sortOrder: 'asc' } },
        // Valoraciones de visitantes: la media ya vive en Business.rating y
        // aquí llevamos la cantidad para mostrar "4.8 (12 valoraciones)".
        _count: { select: { ratings: true } },
      },
    }),
  ])

  const settings: Record<string, string> = {}
  for (const row of settingsRows) settings[row.key] = row.value

  // ratingCount junto a la media permite ordenar el inicio por nota y
  // desempatar por cantidad de valoraciones.
  const businessesWithCount = businesses.map((b) => ({
    ...b,
    ratingCount: b._count.ratings,
  }))

  return NextResponse.json({ settings, categories, provinces, businesses: businessesWithCount })
}
