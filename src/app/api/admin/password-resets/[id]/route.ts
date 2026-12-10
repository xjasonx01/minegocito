import { randomBytes } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard } from '@/lib/admin-api'
import { hashPassword } from '@/lib/auth'

export const dynamic = 'force-dynamic'

// Genera una contraseña temporal legible: 10 caracteres sin letras ambiguas
// (sin l, I, 1, O, 0) para que el dueño no se equivoque al escribirla.
function generateTempPassword(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  const bytes = randomBytes(10)
  let out = ''
  for (const b of bytes) out += alphabet[b % alphabet.length]
  return out
}

// Resuelve una solicitud «Olvidé mi contraseña»:
//  - action=reset: le pone una contraseña temporal a la cuenta del dueño
//    (solo passwordHash y active=true; su negocio y el resto de sus datos
//    NO se tocan) y marca la solicitud como resuelta.
//  - action=discard: marca la solicitud como descartada sin cambiar nada.
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard()
  if (g instanceof NextResponse) return g
  const { id } = await params
  try {
    const body = await req.json()
    const action = String(body?.action || '')

    const request = await db.passwordResetRequest.findUnique({ where: { id } })
    if (!request) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 })
    }

    if (action === 'discard') {
      await db.passwordResetRequest.update({
        where: { id },
        data: { status: 'descartada', resolvedAt: new Date() },
      })
      return NextResponse.json({ ok: true })
    }

    if (action === 'reset') {
      // Contraseña elegida por el desarrollador o temporal generada aquí.
      const password = body?.password != null && String(body.password) !== '' ? String(body.password) : generateTempPassword()
      if (password.length < 8) {
        return NextResponse.json({ error: 'invalid_data' }, { status: 400 })
      }
      const owner = await db.ownerUser.findUnique({ where: { email: request.email } })
      if (!owner) {
        return NextResponse.json({ error: 'owner_not_found' }, { status: 404 })
      }
      // SOLO la contraseña y el estado del acceso: el vínculo con su negocio
      // (businessId), su nombre y sus productos quedan exactamente igual.
      await db.ownerUser.update({
        where: { id: owner.id },
        data: { passwordHash: hashPassword(password), active: true },
      })
      await db.passwordResetRequest.update({
        where: { id },
        data: { status: 'resuelta', resolvedAt: new Date() },
      })
      return NextResponse.json({ ok: true, password })
    }

    return NextResponse.json({ error: 'invalid_action' }, { status: 400 })
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
}
