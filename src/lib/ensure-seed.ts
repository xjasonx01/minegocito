// Garantiza que la base de datos tenga contenido inicial.
// Se ejecuta automáticamente en la primera petición (local y en Render/Neon).
//
// Estrategia:
//  - Ajustes, cuentas (desarrollador y dueño de prueba) y datos de
//    referencia (provincias, municipios, categorías) se sincronizan SIEMPRE
//    con upserts/creaciones puntuales: al desplegar una versión nueva, las
//    provincias, municipios y categorías añadidos aparecen solos.
//  - Las columnas nuevas del modelo Business se añaden de forma idempotente
//    (ver ensureBusinessColumns), sin pasos manuales de migración.
//  - Negocios y productos de ejemplo se siembran solo si no hay ninguno.
import { db } from '@/lib/db'
import { hashPassword } from '@/lib/auth'
import { SETTINGS, CATEGORIES, PROVINCES, BUSINESSES } from '@/lib/seed-data'

// Cuenta de dueño de PRUEBA, lista para entrar al panel del dueño y crear
// un negocio de prueba. El desarrollador puede eliminarla luego desde el
// panel del desarrollador (#/desarrollador → Dueños).
const TEST_OWNER_EMAIL = (process.env.TEST_OWNER_EMAIL || 'dueno@minegocito.cu').toLowerCase()
const TEST_OWNER_PASSWORD = process.env.TEST_OWNER_PASSWORD || 'Prueba2026'

let seedPromise: Promise<void> | null = null

export function ensureSeed(): Promise<void> {
  if (!seedPromise) {
    seedPromise = doSeed().catch((e) => {
      seedPromise = null
      throw e
    })
  }
  return seedPromise
}

// El esquema evoluciona entre versiones: las columnas nuevas del modelo
// Business se añaden aquí de forma idempotente para que el despliegue
// (Render/Neon) no necesite pasos manuales de migración.
async function ensureBusinessColumns() {
  const url = process.env.DATABASE_URL || ''
  const isPostgres = /^postgres(ql)?:\/\//i.test(url)
  const columns: Array<[string, string]> = [
    ['whatsappGroup', 'TEXT'],
    ['telegramGroup', 'TEXT'],
    // Moneda de venta del negocio (CUP | USD | EUR). Los negocios creados
    // antes de esta versión quedan en CUP, la moneda por defecto.
    ['currency', 'TEXT'],
  ]
  await ensureColumns('Business', columns, isPostgres)
  // ALTER TABLE ADD COLUMN deja la columna vacía en las filas existentes:
  // se rellenan con la moneda por defecto (idempotente).
  await db.$executeRawUnsafe(`UPDATE "Business" SET "currency" = 'CUP' WHERE "currency" IS NULL`)
  // Stock de productos (null = producto único, se compra 1 sola vez;
  // 0 = agotado). Se añade de forma idempotente igual que las demás columnas.
  await ensureColumns('Product', [['stock', 'INTEGER']], isPostgres)
  // Moneda por producto (CUP | USD | EUR) y venta mayorista. Columnas nuevas
  // del modelo Product, añadidas de forma idempotente.
  await ensureColumns(
    'Product',
    [
      ['currency', 'TEXT'],
      ['wholesaleQty', 'INTEGER'],
      ['wholesalePrice', isPostgres ? 'DOUBLE PRECISION' : 'REAL'],
    ],
    isPostgres,
  )
  // ALTER TABLE ADD COLUMN deja la columna vacía en las filas existentes:
  // los productos creados antes de esta versión se quedan con la moneda que
  // tenía su negocio (así su stock sigue cobrándose igual) y solo quedan en
  // CUP los que no tengan negocio con moneda definida. Idempotente.
  await db.$executeRawUnsafe(
    `UPDATE "Product" SET "currency" = COALESCE((SELECT b."currency" FROM "Business" b WHERE b."id" = "Product"."businessId"), 'CUP') WHERE "currency" IS NULL`,
  )
  // Tabla Order (bandeja de pedidos del dueño). Igual que las columnas
  // nuevas, se crea sin pasos manuales de migración al desplegar.
  await ensureOrderTable(isPostgres)
  // Tablas nuevas de esta versión: valoraciones de visitantes
  // (BusinessRating) y reportes de estafa (BusinessReport). También se crean
  // de forma idempotente para desplegar sin pasos manuales de migración.
  await ensureRatingReportTables(isPostgres)
  // Columnas nuevas de esta versión: media de estrellas por producto
  // (Product.rating) y teléfono de contacto en las solicitudes de negocios
  // (ContactMessage.phone). Se añaden de forma idempotente.
  await ensureColumns('Product', [['rating', isPostgres ? 'DOUBLE PRECISION' : 'REAL']], isPostgres)
  await ensureColumns('ContactMessage', [['phone', 'TEXT']], isPostgres)
  // Tabla nueva de esta versión: valoraciones de productos (ProductRating).
  await ensureProductRatingTable(isPostgres)
  // Tabla nueva de esta versión: solicitudes «Olvidé mi contraseña» de los
  // dueños (PasswordResetRequest). También se crea de forma idempotente.
  await ensurePasswordResetTable(isPostgres)
}

// Crea las tablas "BusinessRating" y "BusinessReport" si todavía no existen
// (despliegues sobre bases ya creadas con versiones anteriores). El DDL
// replica el que generaría `prisma db push`, así que las dos vías son
// intercambiables.
async function ensureRatingReportTables(isPostgres: boolean) {
  if (isPostgres) {
    await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "BusinessRating" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "businessId" TEXT NOT NULL,
      "visitorId" TEXT NOT NULL,
      "stars" INTEGER NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`)
    try {
      await db.$executeRawUnsafe(`ALTER TABLE "BusinessRating" ADD CONSTRAINT "BusinessRating_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE`)
    } catch (e) {
      const msg = String((e as { message?: string })?.message || e)
      if (!msg.toLowerCase().includes('already exists')) throw e
    }
    await db.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "BusinessRating_businessId_visitorId_key" ON "BusinessRating"("businessId", "visitorId")`)
    await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "BusinessRating_businessId_idx" ON "BusinessRating"("businessId")`)

    await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "BusinessReport" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "businessId" TEXT NOT NULL,
      "visitorId" TEXT NOT NULL,
      "message" TEXT NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'pendiente',
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`)
    try {
      await db.$executeRawUnsafe(`ALTER TABLE "BusinessReport" ADD CONSTRAINT "BusinessReport_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE`)
    } catch (e) {
      const msg = String((e as { message?: string })?.message || e)
      if (!msg.toLowerCase().includes('already exists')) throw e
    }
    await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "BusinessReport_businessId_idx" ON "BusinessReport"("businessId")`)
  } else {
    try {
      await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "BusinessRating" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "businessId" TEXT NOT NULL,
        "visitorId" TEXT NOT NULL,
        "stars" INTEGER NOT NULL,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "BusinessRating_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE
      )`)
      await db.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "BusinessRating_businessId_visitorId_key" ON "BusinessRating"("businessId", "visitorId")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "BusinessRating_businessId_idx" ON "BusinessRating"("businessId")`)

      await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "BusinessReport" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "businessId" TEXT NOT NULL,
        "visitorId" TEXT NOT NULL,
        "message" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'pendiente',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "BusinessReport_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE
      )`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "BusinessReport_businessId_idx" ON "BusinessReport"("businessId")`)
    } catch (e) {
      const msg = String((e as { message?: string })?.message || e)
      if (!msg.toLowerCase().includes('already exists')) throw e
    }
  }
}

// Crea la tabla "Order" si todavía no existe (despliegues sobre bases ya
// creadas con versiones anteriores). El DDL replica el que generaría
// `prisma db push`, así que las dos vías son intercambiables.
async function ensureOrderTable(isPostgres: boolean) {
  if (isPostgres) {
    await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "Order" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "businessId" TEXT NOT NULL,
      "items" TEXT NOT NULL,
      "total" DOUBLE PRECISION NOT NULL,
      "buyerName" TEXT,
      "buyerNote" TEXT,
      "status" TEXT NOT NULL DEFAULT 'pendiente',
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`)
    // La clave foránea se añade aparte: CREATE TABLE IF NOT EXISTS no la
    // garantiza si la tabla ya existía de un intento anterior.
    try {
      await db.$executeRawUnsafe(`ALTER TABLE "Order" ADD CONSTRAINT "Order_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE`)
    } catch (e) {
      const msg = String((e as { message?: string })?.message || e)
      if (!msg.toLowerCase().includes('already exists')) throw e
    }
    await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "Order_businessId_idx" ON "Order"("businessId")`)
  } else {
    try {
      await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "Order" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "businessId" TEXT NOT NULL,
        "items" TEXT NOT NULL,
        "total" REAL NOT NULL,
        "buyerName" TEXT,
        "buyerNote" TEXT,
        "status" TEXT NOT NULL DEFAULT 'pendiente',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Order_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE
      )`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "Order_businessId_idx" ON "Order"("businessId")`)
    } catch (e) {
      const msg = String((e as { message?: string })?.message || e)
      if (!msg.toLowerCase().includes('already exists')) throw e
    }
  }
}

// Crea la tabla "ProductRating" (valoraciones de productos por visitantes) si
// todavía no existe. El DDL replica el que generaría `prisma db push`, así
// que las dos vías son intercambiables.
async function ensureProductRatingTable(isPostgres: boolean) {
  if (isPostgres) {
    await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "ProductRating" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "productId" TEXT NOT NULL,
      "visitorId" TEXT NOT NULL,
      "stars" INTEGER NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`)
    try {
      await db.$executeRawUnsafe(`ALTER TABLE "ProductRating" ADD CONSTRAINT "ProductRating_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE`)
    } catch (e) {
      const msg = String((e as { message?: string })?.message || e)
      if (!msg.toLowerCase().includes('already exists')) throw e
    }
    await db.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "ProductRating_productId_visitorId_key" ON "ProductRating"("productId", "visitorId")`)
    await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "ProductRating_productId_idx" ON "ProductRating"("productId")`)
  } else {
    try {
      await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "ProductRating" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "productId" TEXT NOT NULL,
        "visitorId" TEXT NOT NULL,
        "stars" INTEGER NOT NULL,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "ProductRating_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE
      )`)
      await db.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "ProductRating_productId_visitorId_key" ON "ProductRating"("productId", "visitorId")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "ProductRating_productId_idx" ON "ProductRating"("productId")`)
    } catch (e) {
      const msg = String((e as { message?: string })?.message || e)
      if (!msg.toLowerCase().includes('already exists')) throw e
    }
  }
}

// Crea la tabla "PasswordResetRequest" (solicitudes «Olvidé mi contraseña»
// de los dueños) si todavía no existe. El DDL replica el que generaría
// `prisma db push`, así que las dos vías son intercambiables.
async function ensurePasswordResetTable(isPostgres: boolean) {
  if (isPostgres) {
    await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "PasswordResetRequest" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "email" TEXT NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'pendiente',
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "resolvedAt" TIMESTAMP(3)
    )`)
    await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "PasswordResetRequest_email_idx" ON "PasswordResetRequest"("email")`)
    await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "PasswordResetRequest_status_idx" ON "PasswordResetRequest"("status")`)
  } else {
    try {
      await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "PasswordResetRequest" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "email" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'pendiente',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "resolvedAt" DATETIME
      )`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "PasswordResetRequest_email_idx" ON "PasswordResetRequest"("email")`)
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "PasswordResetRequest_status_idx" ON "PasswordResetRequest"("status")`)
    } catch (e) {
      const msg = String((e as { message?: string })?.message || e)
      if (!msg.toLowerCase().includes('already exists')) throw e
    }
  }
}

async function ensureColumns(table: string, columns: Array<[string, string]>, isPostgres: boolean) {
  for (const [name, type] of columns) {
    if (isPostgres) {
      // Postgres admite IF NOT EXISTS: no falla si la columna ya existe.
      await db.$executeRawUnsafe(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "${name}" ${type}`)
    } else {
      // SQLite no admite IF NOT EXISTS: se ignora el error de columna duplicada.
      try {
        await db.$executeRawUnsafe(`ALTER TABLE "${table}" ADD COLUMN "${name}" ${type}`)
      } catch (e) {
        const msg = String((e as { message?: string })?.message || e)
        if (!msg.toLowerCase().includes('duplicate column')) throw e
      }
    }
  }
}

async function doSeed() {
  // Columnas nuevas antes de usar el modelo Business.
  await ensureBusinessColumns()

  // Ajustes del sitio: se sincronizan SIEMPRE (aunque la base ya tenga datos)
  // para que el correo, WhatsApp y Telegram del desarrollador estén al día.
  for (const [key, value] of Object.entries(SETTINGS)) {
    await db.setting.upsert({ where: { key }, update: { value }, create: { key, value } })
  }

  // Cuenta de dueño de prueba: disponible siempre para poder probar el
  // flujo completo (entrar → crear negocio → verlo en la página principal).
  await db.ownerUser.upsert({
    where: { email: TEST_OWNER_EMAIL },
    update: {},
    create: {
      email: TEST_OWNER_EMAIL,
      name: 'Dueño de prueba',
      passwordHash: hashPassword(TEST_OWNER_PASSWORD),
    },
  })

  // Usuario desarrollador inicial (panel privado #/desarrollador)
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@minegocito.cu').toLowerCase()
  const adminPassword = process.env.ADMIN_PASSWORD || 'Minegocito2026'
  await db.adminUser.upsert({
    where: { email: adminEmail },
    update: {},
    create: { email: adminEmail, passwordHash: hashPassword(adminPassword) },
  })

  await syncReferenceData()

  // Negocios y productos de ejemplo: solo si la base no tiene ninguno.
  if ((await db.business.count()) === 0) {
    await seedBusinesses()
  }
}

// Provincias, municipios y categorías: se crean los que falten, sin tocar
// los que el desarrollador haya editado o desactivado.
async function syncReferenceData() {
  // ---- Provincias y municipios ----
  const existingProvinces = new Set(
    (await db.province.findMany({ select: { slug: true } })).map((p) => p.slug)
  )
  const existingMunicipalities = new Set(
    (await db.municipality.findMany({ select: { slug: true } })).map((m) => m.slug)
  )

  for (const [pi, p] of PROVINCES.entries()) {
    let provinceId: string
    if (existingProvinces.has(p.slug)) {
      const found = await db.province.findUnique({ where: { slug: p.slug }, select: { id: true } })
      if (!found) continue
      provinceId = found.id
    } else {
      const created = await db.province.create({
        data: { slug: p.slug, name: p.name, nameEn: p.nameEn, sortOrder: pi + 1 },
      })
      provinceId = created.id
    }
    const missing = p.municipalities.filter((m) => !existingMunicipalities.has(m.slug))
    if (missing.length > 0) {
      await db.municipality.createMany({
        data: missing.map((m) => ({
          slug: m.slug,
          name: m.name,
          provinceId,
          sortOrder: m.sortOrder,
        })),
      })
    }
  }

  // ---- Categorías (solo crear las que falten) ----
  const existingCategories = new Set(
    (await db.category.findMany({ select: { slug: true } })).map((c) => c.slug)
  )
  const missingCategories = CATEGORIES.filter((c) => !existingCategories.has(c.slug))
  if (missingCategories.length > 0) {
    await db.category.createMany({ data: missingCategories })
  }
}

async function seedBusinesses() {
  // Mapas slug → id de categorías y municipios
  const catMap = new Map<string, string>()
  for (const c of await db.category.findMany({ select: { id: true, slug: true } })) {
    catMap.set(c.slug, c.id)
  }
  const munMap = new Map<string, string>()
  for (const m of await db.municipality.findMany({ select: { id: true, slug: true } })) {
    munMap.set(m.slug, m.id)
  }

  for (const [i, b] of BUSINESSES.entries()) {
    const categoryId = catMap.get(b.category)
    const municipalityId = munMap.get(b.municipality)
    if (!categoryId || !municipalityId) continue // datos de referencia ausentes

    const created = await db.business.create({
      data: {
        slug: b.slug,
        name: b.name,
        nameEn: b.nameEn,
        description: b.description,
        descriptionEn: b.descriptionEn,
        categoryId,
        municipalityId,
        address: b.address,
        phone: b.phone,
        whatsapp: b.whatsapp,
        hours: b.hours,
        coverUrl: b.cover,
        rating: b.rating,
        featured: !!b.featured,
        delivery: !!b.delivery,
        sortOrder: i + 1,
      },
    })
    for (const [j, p] of b.products.entries()) {
      await db.product.create({
        data: {
          businessId: created.id,
          name: p.name,
          nameEn: p.nameEn,
          description: p.description,
          descriptionEn: undefined,
          price: p.price,
          imageUrl: p.img,
          sortOrder: j + 1,
        },
      })
    }
  }
}
