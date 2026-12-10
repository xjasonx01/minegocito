import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeed } from '@/lib/ensure-seed'

export const dynamic = 'force-dynamic'

// «Olvidé mi contraseña» del dueño de negocio: crea una solicitud pendiente
// que el desarrollador ve en su panel (#/desarrollador → Contraseñas).
//
// Es una ruta pública, así que:
//  - Responde SIEMPRE { ok: true }: si el correo no existe o está mal
//    escrito no se revela (nadie puede usarla para adivinar qué cuentas
//    tienen acceso).
//  - Solo se guarda una solicitud pendiente por correo: si ya hay una, se
//    renueva la fecha (sube en la bandeja del desarrollador) en vez de
//    acumular filas.
export async function POST(req: NextRequest) {
  try {
    await ensureSeed()
    const body = await req.json()
    const email = String(body?.email || '').trim().toLowerCase()
    // Validación de formato básica: sin @ o con espacios no pasa.
    if (!email || !email.includes('@') || /\s/.test(email)) {
      return NextResponse.json({ error: 'invalid_email' }, { status: 400 })
    }

    const owner = await db.ownerUser.findUnique({ where: { email } })
    // Respuesta idéntica exista o no la cuenta (sin filtración de información).
    if (!owner) {
      return NextResponse.json({ ok: true })
    }

    const pending = await db.passwordResetRequest.findFirst({
      where: { email, status: 'pendiente' },
      select: { id: true },
    })
    if (pending) {
      // Renueva la solicitud existente para que aparezca como la más reciente.
      await db.passwordResetRequest.update({
        where: { id: pending.id },
        data: { createdAt: new Date() },
      })
    } else {
      await db.passwordResetRequest.create({ data: { email } })
    }
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
}
