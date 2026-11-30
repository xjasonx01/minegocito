import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireOwnerWithBusiness } from '@/lib/owner-api'

export const dynamic = 'force-dynamic'

// Bandeja de pedidos del dueño: los últimos 200 pedidos de su negocio,
// del más reciente al más antiguo.
export async function GET() {
  const guard = await requireOwnerWithBusiness()
  if (guard instanceof NextResponse) return guard

  const orders = await db.order.findMany({
    where: { businessId: guard.businessId },
    orderBy: { createdAt: 'desc' },
    take: 200,
  })

  return NextResponse.json({ orders })
}

// Limpiar la bandeja: elimina todos los pedidos ya atendidos del negocio
// (vendidos o no vendidos; "concretado" es el nombre interno antiguo de
// "vendido"). Los pendientes no se tocan. No afecta el stock: esos pedidos
// ya lo descontaron (o nunca debieron hacerlo) al marcarse.
export async function DELETE() {
  const guard = await requireOwnerWithBusiness()
  if (guard instanceof NextResponse) return guard

  const result = await db.order.deleteMany({
    where: {
      businessId: guard.businessId,
      status: { in: ['vendido', 'cancelado', 'concretado'] },
    },
  })

  return NextResponse.json({ ok: true, deleted: result.count })
}
