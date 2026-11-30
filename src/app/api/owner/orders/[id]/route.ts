import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireOwnerWithBusiness } from '@/lib/owner-api'
import { unitPriceFor } from '@/lib/pricing'

export const dynamic = 'force-dynamic'

type OrderItem = { productId: string; name?: string; price?: number; qty: number }

type IncomingItem = { productId?: unknown; qty?: unknown }

// Decodifica el snapshot JSON de los productos de un pedido. Si el formato
// no es válido se devuelve una lista vacía (el pedido se puede vender
// igualmente, solo que no descuenta stock).
function parseItems(raw: string): OrderItem[] {
  try {
    const arr = JSON.parse(raw) as unknown
    if (!Array.isArray(arr)) return []
    return arr
      .filter(
        (i): i is OrderItem =>
          !!i && typeof i === 'object' &&
          typeof (i as OrderItem).productId === 'string' &&
          typeof (i as OrderItem).qty === 'number',
      )
      .map((i) => ({ productId: i.productId, qty: Math.max(1, Math.round(i.qty || 1)) }))
  } catch {
    return []
  }
}

// Normaliza la lista ajustada que envía el dueño: productos que existen,
// pertenecen a su negocio y cantidades enteras entre 1 y 999.
function parseIncomingItems(raw: unknown): Array<{ productId: string; qty: number }> {
  if (!Array.isArray(raw)) return []
  const items: Array<{ productId: string; qty: number }> = []
  for (const item of raw.slice(0, 100)) {
    if (!item || typeof item !== 'object') continue
    const productId = String((item as IncomingItem).productId ?? '')
    const qty = Math.round(Number((item as IncomingItem).qty))
    if (!productId || !Number.isFinite(qty) || qty < 1) continue
    items.push({ productId, qty: Math.min(999, qty) })
  }
  return items
}

// Acciones del dueño sobre un pedido de su negocio:
//  - vendido: la venta se realizó → descuenta el stock de cada producto
//    vendido y marca el pedido. El dueño puede enviar en `items` la lista
//    final ajustada (mismas cantidades, menos productos o productos extra
//    del catálogo); si no la envía, se usa el snapshot original del pedido.
//    En el registro del pedido queda guardada la lista final con el total
//    recalculado.
//  - cancelado: el comprador no compró → no se toca el stock.
// Compatibilidad: los pedidos guardados antes de esta versión usan el
// estado interno "concretado"; se acepta como alias de "vendido" y en
// pantalla también se muestra como "Vendido".
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOwnerWithBusiness()
  if (guard instanceof NextResponse) return guard
  const { id } = await params

  let action = ''
  let incoming: Array<{ productId: string; qty: number }> | null = null
  try {
    const body = await req.json()
    action = String(body.action || '')
    if (body.items !== undefined) incoming = parseIncomingItems(body.items)
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
  if (action !== 'vendido' && action !== 'cancelado' && action !== 'concretado') {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
  // "concretado" es el nombre interno antiguo de "vendido".
  const ventaRealizada = action === 'vendido' || action === 'concretado'

  const order = await db.order.findUnique({ where: { id } })
  if (!order || order.businessId !== guard.businessId) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }
  // Solo los pedidos pendientes admiten cambios: evita descontar el stock
  // dos veces si el dueño pulsa "Vender" por accidente.
  if (order.status !== 'pendiente') {
    return NextResponse.json({ error: 'already_processed' }, { status: 409 })
  }

  if (ventaRealizada) {
    const original = parseItems(order.items)

    // Precios y nombres del momento del pedido: lo que el comprador vio al
    // pedir manda para los productos originales.
    const snapshot = new Map(original.map((i) => [i.productId, i]))

    // Productos del catálogo de este negocio (activos o no: un producto
    // desactivado después del pedido puede haberse vendido igualmente).
    const catalog = await db.product.findMany({ where: { businessId: guard.businessId } })
    const byId = new Map(catalog.map((p) => [p.id, p]))

    // Lista final: si el dueño no envió ajustes, se usa el snapshot tal cual.
    const requested = incoming ?? original.map((i) => ({ productId: i.productId, qty: i.qty }))

    // Guarda contra ids repetidos en la lista enviada.
    const seen = new Set<string>()
    const finalItems: Array<{
      productId: string
      name: string
      price: number
      regularPrice: number
      currency: string
      qty: number
    }> = []
    for (const item of requested) {
      if (seen.has(item.productId)) continue
      const product = byId.get(item.productId)
      // Un producto eliminado del catálogo no entra en la venta final.
      if (!product) continue
      seen.add(item.productId)
      const snap = snapshot.get(item.productId)
      finalItems.push({
        productId: product.id,
        name: snap?.name || product.name,
        // Precio unitario vigente para la CANTIDAD FINAL: si el dueño ajustó
        // las cantidades, se vuelve a aplicar la regla mayorista del catálogo
        // (bajar de N unidades quitaría el mayorista; subirlas lo aplicaría).
        price: unitPriceFor(product, item.qty),
        regularPrice: product.price,
        currency: product.currency || 'CUP',
        qty: item.qty,
      })
    }

    // El registro del pedido refleja lo que realmente se vendió (si algún
    // producto ya no existe, se conserva el snapshot original a modo de
    // historial y el pedido se marca sin descontar nada de ese producto).
    const recordItems = finalItems.length > 0
      ? JSON.stringify(finalItems)
      : JSON.stringify(original.map((i) => ({ ...i })))
    const recordTotal = finalItems.reduce((acc, i) => acc + i.price * i.qty, 0)

    // Transacción: descuenta el stock de la lista final y actualiza el
    // pedido de forma atómica.
    await db.$transaction(async (tx) => {
      for (const item of finalItems) {
        const product = byId.get(item.productId)
        if (!product) continue
        // Un producto único (stock null) pasa a 0 = agotado tras venderse;
        // el stock nunca queda en negativo.
        const nextStock =
          product.stock == null ? 0 : Math.max(0, product.stock - item.qty)
        await tx.product.update({ where: { id: product.id }, data: { stock: nextStock } })
      }
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: 'vendido',
          items: recordItems,
          total: finalItems.length > 0 ? recordTotal : order.total,
        },
      })
    })
  } else {
    await db.order.update({ where: { id: order.id }, data: { status: 'cancelado' } })
  }

  return NextResponse.json({ ok: true })
}

// Eliminar un pedido de la bandeja del dueño: sirve para limpiar los ya
// atendidos (vendidos o no vendidos) y mantener el área visualmente ligera.
// No toca el stock: los pedidos pendientes nunca lo descontaron y los
// atendidos ya lo descontaron al marcarse.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOwnerWithBusiness()
  if (guard instanceof NextResponse) return guard
  const { id } = await params

  const order = await db.order.findUnique({ where: { id } })
  if (!order || order.businessId !== guard.businessId) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  await db.order.delete({ where: { id: order.id } })
  return NextResponse.json({ ok: true })
}
