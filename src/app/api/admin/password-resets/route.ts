import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeed } from '@/lib/ensure-seed'
import { guard } from '@/lib/admin-api'

export const dynamic = 'force-dynamic'

// Lista de solicitudes «Olvidé mi contraseña» para el panel del
// desarrollador, con los datos de la cuenta del dueño y de su negocio
// (para poder identificarlo de un vistazo y avisarle por WhatsApp).
export async function GET() {
  const g = await guard()
  if (g instanceof NextResponse) return g
  await ensureSeed()

  const resets = await db.passwordResetRequest.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  // Cuenta y negocio de cada correo solicitante (sin relación directa en el
  // esquema: la solicitud va por el correo). Si el dueño cambió su correo
  // después de pedir el reset, la fila queda sin datos de cuenta.
  const emails = [...new Set(resets.map((r) => r.email))]
  const owners = emails.length
    ? await db.ownerUser.findMany({
        where: { email: { in: emails } },
        select: {
          id: true,
          email: true,
          name: true,
          active: true,
          business: { select: { name: true, slug: true } },
        },
      })
    : []
  const byEmail = new Map(owners.map((o) => [o.email, o]))

  return NextResponse.json({
    resets: resets.map((r) => {
      const o = byEmail.get(r.email)
      return {
        id: r.id,
        email: r.email,
        status: r.status,
        createdAt: r.createdAt,
        resolvedAt: r.resolvedAt,
        ownerId: o?.id ?? null,
        ownerName: o?.name ?? null,
        ownerActive: o?.active ?? null,
        businessName: o?.business?.name ?? null,
        businessSlug: o?.business?.slug ?? null,
      }
    }),
  })
}
