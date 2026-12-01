import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

// Mensaje de contacto desde la web (se ve en el panel del desarrollador).
// kind = "join" cuando viene del apartado "Publica tu negocio": ahí el
// aspirante a dueño deja además su teléfono de contacto (con WhatsApp), que
// es el número por el que se le avisa cuando ya puede entrar al panel
// (minegocito.onrender.com/#/panel) y crear su negocio.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const name = String(body.name || '').trim().slice(0, 120)
    const contact = String(body.contact || '').trim().slice(0, 160)
    const phone = String(body.phone || '').trim().slice(0, 40)
    const message = String(body.message || '').trim().slice(0, 2000)
    const kind = body.kind === 'join' ? 'join' : 'general'
    if (!name || !contact || !message) {
      return NextResponse.json({ error: 'missing_fields' }, { status: 400 })
    }
    // Las solicitudes de publicación exigen el número de contacto: sin él el
    // desarrollador no podría avisar al aspirante de que su cuenta está lista.
    if (kind === 'join' && !phone) {
      return NextResponse.json({ error: 'missing_fields' }, { status: 400 })
    }
    await db.contactMessage.create({ data: { name, contact, message, kind, phone: phone || null } })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
}
