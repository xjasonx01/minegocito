// Cliente API compartido por el panel del dueño: el panel principal
// (owner-view.tsx) y la bandeja de pedidos (owner-view-orders.tsx) usan la
// misma función para hablar con las rutas /api/owner/* y /api/auth/*.

export async function api<T = Record<string, unknown>>(
  path: string,
  method: string,
  body?: unknown,
): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) throw new Error(String(json.error || `http_${res.status}`))
  return json as T
}
