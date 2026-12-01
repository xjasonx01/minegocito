import { randomUUID } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'

// Identidad anónima del visitante en una cookie propia (no requiere cuenta).
// Sirve para que cada visitante valore un negocio una sola vez (puede cambiar
// su nota) y no acumule reportes repetidos del mismo negocio pendientes.
export const VISITOR_COOKIE = 'mg_visitor'
const COOKIE_MAX_AGE = 365 * 24 * 3600 // 1 año

// Lee el id del visitante de la cookie; si no la trae, genera uno nuevo.
export function resolveVisitor(req: NextRequest): { visitorId: string; isNew: boolean } {
  const existing = req.cookies.get(VISITOR_COOKIE)?.value
  if (existing) return { visitorId: existing, isNew: false }
  return { visitorId: randomUUID(), isNew: true }
}

// Fija la cookie del visitante en la respuesta (solo si era nueva).
export function setVisitorCookie(res: NextResponse, visitorId: string) {
  res.cookies.set(VISITOR_COOKIE, visitorId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: COOKIE_MAX_AGE,
  })
}
