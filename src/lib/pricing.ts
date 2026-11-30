// Reglas de precio compartidas por el frontend (carrito, fichas) y las rutas
// API (pedido y concretado). Única fuente de verdad de la venta mayorista,
// para que lo que ve el comprador siempre coincida con lo que cobra el server.
//
// Venta mayorista: el dueño define en cada producto una cantidad N y un
// precio mayorista. Cuando el comprador pide N unidades o más de ese
// producto, el precio por unidad baja a wholesalePrice (para TODAS las
// unidades) y el total del carrito se recalcula. El server recalcula el
// precio con estas mismas reglas al registrar el pedido, así que el
// comprador no puede enviar precios inventados.

export type WholesaleSource = {
  price: number
  wholesaleQty: number | null
  wholesalePrice: number | null
}

/** ¿La cantidad `qty` activa el precio mayorista del producto? */
export function isWholesaleApplied(p: WholesaleSource, qty: number): boolean {
  return p.wholesaleQty != null && p.wholesalePrice != null && qty >= p.wholesaleQty
}

/** Precio unitario vigente para `qty` unidades del producto. */
export function unitPriceFor(p: WholesaleSource, qty: number): number {
  return isWholesaleApplied(p, qty) ? (p.wholesalePrice as number) : p.price
}

/**
 * Normaliza los datos de mayorista que llegan del panel del dueño.
 * Solo quedan si son válidos JUNTOS: cantidad entera >= 2 (con 1 el precio
 * "mayorista" sería siempre el único precio) y precio >= 0 menor al precio
 * normal. Si algo no cuadra se devuelve sin mayorista (null, null), igual
 * que hace la API con el resto de campos numéricos.
 */
export function normalizeWholesale(
  qty: unknown,
  price: unknown,
  regularPrice: number,
): { wholesaleQty: number | null; wholesalePrice: number | null } {
  const present = (v: unknown) => v !== null && v !== undefined && v !== ''
  const q = Math.round(Number(qty))
  const w = Number(price)
  const valid =
    present(qty) &&
    present(price) &&
    Number.isFinite(q) &&
    q >= 2 &&
    Number.isFinite(w) &&
    w >= 0 &&
    w < regularPrice
  if (!valid) return { wholesaleQty: null, wholesalePrice: null }
  return { wholesaleQty: q, wholesalePrice: w }
}
