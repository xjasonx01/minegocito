# Minegocito — Carrito, stock, bandeja de pedidos, moneda por producto, mayorista y accesibilidad

## Novedades: monedas sin confusión, pantalla completa en móvil y «Olvidé mi contraseña»

- **Moneda siempre visible: `$X USD` y `$X CUP`** — el símbolo `$` es el mismo
  para el peso cubano y el dólar, así que ahora **todos** los importes llevan
  el código de la moneda después del monto: `$1.500 CUP` y `$30 USD` nunca se
  confunden. El euro sigue con su símbolo (`25 €`). Aplica en todo: catálogo,
  ficha de producto, carrito, barra flotante, mensaje de WhatsApp, bandeja de
  pedidos, diálogo de venta y los totales agrupados (`$1.500 CUP + $45 USD`).
  El cambio vive en `formatPrice` (`src/components/store/types.ts`), la única
  función que pinta precios en la app.
- **Pantalla completa en móvil (sin franja a la derecha)** — en los teléfonos
  la página podía desplazarse unos píxeles hacia la derecha y dejaba ver una
  franja vacía. Tres arreglos:
  1. La **cabecera ya no desborda** en pantallas estrechas: «Inicio» y
     «Negocios» son iconos sin texto en móvil (igual que «Publica tu
     negocio») y las etiquetas aparecen desde pantallas medianas; el nombre
     del sitio se trunca en vez de empujar la fila.
  2. CSS global (`globals.css`): `overflow-x: clip` en `html` y `body` —
     ningún elemento puede generar desplazamiento horizontal en ninguna
     página ni panel.
  3. `viewport` explícito con `viewport-fit=cover` en `layout.tsx` para que
     la app ocupe todo el ancho del dispositivo, incluidas las zonas con
     notch.
- **«Olvidé mi contraseña» para los dueños** — en el acceso del dueño
  (#/panel) hay un enlace **«¿Olvidaste tu contraseña?»**. Al tocarlo el
  dueño deja su correo y se crea una **solicitud pendiente** que el
  desarrollador ve en su panel (#/desarrollador → nueva pestaña
  **«Contraseñas»**, con contador rojo de pendientes). Desde ahí el
  desarrollador puede:
  - **Restablecer contraseña**: genera una contraseña temporal legible
    (10 caracteres, sin l/I/1/O/0) — editable antes de aplicar — y al
    confirmar **la muestra una sola vez** con botón de copiar para enviársela
    al dueño. La cuenta del dueño y **su vínculo con su negocito no se
    tocan**: solo cambia la contraseña (y el acceso se reactiva si estaba
    desactivado).
  - **Descartar** la solicitud sin hacer nada.
  Además, en la pestaña **«Dueños»** cada cuenta tiene un botón
  «Restablecer contraseña» para el mismo reset directo, sin solicitud
  previa. La ruta pública responde siempre igual exista o no el correo, para
  que nadie pueda usarla para adivinar qué cuentas tienen acceso, y solo se
  guarda **una solicitud pendiente por correo** (si el dueño insiste, se
  renueva la fecha).

Migración: nada que hacer a mano. La primera petición crea la tabla
`PasswordResetRequest` (idempotente, en PostgreSQL/Neon y en SQLite), igual
que las versiones anteriores. Los modelos están en los dos esquemas Prisma
(`schema.prisma` y `schema.sqlite.prisma`).

## Novedades: teléfono en la solicitud, ficha de producto con foto ampliada y estrellas por producto

- **Número de contacto en la solicitud** — en «Publica tu negocio» el
  aspirante deja además su **número de WhatsApp (obligatorio)**. Es el
  teléfono por el que el desarrollador le avisa que ya puede entrar a
  `minegocito.onrender.com/#/panel` y crear su negocio. En el panel del
  desarrollador (#/desarrollador → Solicitudes) cada solicitud muestra el
  número y un botón **«Avisar por WhatsApp»** que abre el chat con un
  mensaje pre-escrito de aprobación.
- **Ficha de producto** — al tocar la foto (o el nombre) de un producto del
  catálogo se abre su ficha: foto grande, descripción completa, precio en su
  moneda, disponibilidad, oferta mayorista y controles del carrito. Volviendo
  a tocar la foto, esta se amplía **a pantalla completa** (se cierra tocando
  en cualquier parte, con la X o con Escape).
- **Estrellas por producto** — cada visitante puede valorar los productos de
  1 a 5 estrellas (una valoración por visitante y producto, sin cuenta: la
  misma cookie anónima de los negocios). La media recalcula `Product.rating`
  y **ordena el catálogo de cada negocio: los mejor valorados aparecen
  primero**; a igual nota manda el orden que definió el dueño. La tarjeta
  muestra las estrellas junto a la media y la cantidad de valoraciones.
- **Lupa visible en modo oscuro** — el botón de búsqueda de la página de
  inicio tenía el icono casi negro en modo oscuro (`primary-foreground` se
  invierte al oscurecer); ahora es **blanco fijo** y el campo de búsqueda se
  mantiene blanco con texto oscuro legible en los dos temas.

Migración: nada que hacer a mano. La primera petición añade las columnas
`Product.rating` y `ContactMessage.phone` y crea la tabla `ProductRating`
(idempotente, en PostgreSQL/Neon y en SQLite), igual que las versiones
anteriores. Los productos existentes quedan con rating 0 (sin valorar).

Con estos archivos tu app mantiene tres funcionalidades que trabajan juntas y
suma tres mejoras nuevas:

1. **Carrito de compras con pedido por WhatsApp** — el comprador arma su lista
   y la envía al dueño por WhatsApp.
2. **Stock por producto** — el dueño define cuántas unidades tiene de cada
   producto y el comprador no puede pasarse de esa cantidad.
3. **Bandeja de pedidos** — cada pedido queda registrado en la base de datos y
   el dueño lo marca como **vendido** (descuenta el stock) o **no vendido**
   (no toca el stock). Ahora también puede **eliminar** de la bandeja los
   pedidos ya atendidos para mantenerla limpia.

## Novedades de esta actualización: «vendido», limpieza de la bandeja y panel por secciones

- **Terminología de venta** — en toda la app se dice **«vendido» / «no
  vendido»** en lugar de «concretado / no concretado»: los botones («Vender»,
  «Descartar»), los estados de la bandeja («Vendido», «No vendido»,
  «Pendiente»), los avisos y los textos de ayuda. Los pedidos guardados antes
  del cambio siguen viéndose bien: el estado interno antiguo se muestra como
  «Vendido» automáticamente y no hay que migrar nada a mano.
- **Limpieza de la bandeja de pedidos** — una vez que el dueño marca un pedido
  como **vendido** o **no vendido**, aparece el botón **«Eliminar»** en esa
  tarjeta, con confirmación, para sacarlo de la bandeja. También hay un botón
  **«Limpiar atendidos»** que elimina de golpe todos los vendidos y no
  vendidos (los pendientes nunca se tocan). Eliminar no cambia el stock: el
  stock ya se descontó al marcar la venta (o no debía cambiar si fue «no
  vendido»).
- **Panel del dueño por secciones** — igual que el panel del desarrollador,
  ahora el panel del dueño tiene botones de navegación con icono:
  **«Pedidos recibidos»** (con contador rojo de pendientes), **«Editar mi
  negocito»**, **«Mi catálogo»** y **«Mi cuenta»**. Cada botón muestra solo su
  sección, así que la pantalla queda ligera y es más difícil equivocarse.
  Si el dueño aún no creó su negocio, ve directamente el formulario de
  creación como siempre.

Mejoras de esta versión:

- **Moneda de venta por producto** — el negocio conserva su moneda (CUP, USD
  o EUR), que ahora es la **moneda por defecto de sus productos nuevos**. En
  el formulario de cada producto el dueño elige la **moneda de venta de ESE
  producto** y puede cambiarla cuando quiera (también del stock ya creado).
  Catálogo, carrito, mensaje de WhatsApp, bandeja de pedidos y diálogo de
  venta muestran cada precio en la moneda del producto. Si el pedido
  mezcla monedas, los totales se agrupan (`1.500 CUP + $45`). Los productos
  creados antes de esta versión se migran solos a la moneda que tenía su
  negocio, así que se cobran exactamente igual que hasta ahora.
- **Venta mayorista (venta al por mayor)** — en el formulario de cada
  producto el dueño define una **cantidad mínima** (desde 2) y un **precio
  por unidad al por mayor**, que debe ser **menor al precio normal** (las dos
  casillas o ninguna, validado en el formulario y en la API). Cuando el
  comprador lleva esa cantidad o más, **cada unidad se cobra al precio
  mayorista** y el total del carrito se recalcula en vivo. La tarjeta muestra
  la oferta («Mayorista: faltan 10 → $2/u») y al alcanzarla, el aviso
  «¡Precio mayorista aplicado!» con el precio normal tachado. El servidor
  aplica la misma regla al registrar y al vender el pedido (las reglas
  viven en `src/lib/pricing.ts`, única fuente de verdad).
- **Ver/ocultar la contraseña (icono de ojo)** — en cada campo de contraseña
  (acceso del dueño, acceso del desarrollador, crear cuenta de dueño y cambios
  de contraseña) hay un botón con icono de ojo que muestra u oculta lo que se
  está escribiendo.
- **Moneda por defecto del negocio** — al crear (o editar) su negocio, el
  dueño elige en un desplegable si vende por defecto en **CUP**, **USD** o
  **EUR** (`1.000 CUP`, `$30`, `25 €`). Es la moneda con la que se crean sus
  productos nuevos; los negocios anteriores quedan en CUP automáticamente.
- **Ajuste del pedido antes de descontar el stock** — al pulsar «Vender»
  se abre un diálogo donde el dueño ve lo que el comprador pidió y ajusta lo
  que realmente vendió: cambia cantidades, quita productos o agrega otros del
  catálogo. Al aceptar, se descuenta del stock **exactamente esa lista** y el
  registro del pedido queda con esa lista final y su total. Al cambiar
  cantidades, el precio por unidad se recalcula con la regla mayorista
  vigente (igual que hará el servidor); los productos ya eliminados del
  catálogo conservan el precio guardado del pedido.

## Cómo funciona el stock

- En el panel del dueño, el formulario de cada producto tiene un campo
  **«Cantidad disponible (opcional)»**:
  - **Vacío** → el producto se considera **único** y solo se puede comprar
    **una vez** (ej.: una casa que se alquila, un servicio).
  - **Número ≥ 1** → el comprador puede pedir hasta esa cantidad de unidades
    (ej.: 30 dulces, 5 piezas de computadora).
  - **0** → el producto aparece como **agotado** y no se puede agregar al
    carrito hasta que el dueño le ponga stock de nuevo.
- En la ficha pública cada producto muestra su disponibilidad:
  «Producto único», «Disponibles: N» o «Agotado» (con el botón deshabilitado).
- La cantidad se limita por debajo (en el almacén del carrito), no solo
  visualmente: aunque el comprador pulse «+» muchas veces o edite el carrito
  guardado, nunca supera el stock definido.

## Cómo funciona la bandeja de pedidos

1. Cuando el comprador pulsa **«Comprar por WhatsApp»**, la app registra el
   pedido en la base de datos (productos, cantidades, total, nombre y nota del
   comprador) **y además abre WhatsApp como siempre**. El registro tiene un
   tope de 5 segundos: si la red está lenta o sin conexión, el envío por
   WhatsApp nunca se bloquea — la bandeja es un extra, no un requisito.
2. En el panel del dueño aparece la sección **«Pedidos recibidos»** con un
   contador de pendientes. Cada pedido muestra: estado, fecha, productos con
   sus importes (en la moneda del producto), total, comprador y nota.
3. El dueño decide con dos botones:
   - **«Vender»** abre un diálogo para ajustar la venta: suma o resta
     cantidades (con el stock de referencia y la pista «Pidió: N»), quita
     productos del pedido y agrega otros desde el catálogo, con el total
     recalculado en vivo. Al pulsar **«Aceptar y descontar stock»**, la API
     valida la lista final y la descuenta en una transacción (un producto
     único pasa a 0 = agotado; el stock nunca queda negativo). El registro del
     pedido se guarda con esa lista final y su total. Solo se puede vender
     una vez: si se pulsa de nuevo, la API lo rechaza para no descontar dos
     veces.
   - **«Descartar»**: el comprador finalmente no compró → el stock no cambia.
4. **Importante**: el pedido se guarda con nombre y precio del momento
   (snapshot). Si el dueño cambia precios o borra un producto después, el
   histórico del pedido no se altera. Si vendió y un producto ya no existe,
   los demás igual se descuentan.
5. Los precios y el tope de stock los recalcula **el servidor** al recibir el
   pedido: el comprador no puede enviar precios inventados ni cantidades por
   encima del stock disponible.

## Cómo funciona la venta mayorista

- En el formulario de cada producto, la caja **«Venta mayorista»** tiene dos
  casillas: **cantidad mínima** (a partir de 2) y **precio por unidad al por
  mayor**. Se guardan juntas: si dejas una vacía, el producto queda sin
  mayorista. El precio mayorista debe ser **menor al precio normal**.
- En el catálogo público:
  - Con menos de la cantidad mínima, el producto se cobra a su precio normal
    y la tarjeta (o la línea del carrito) muestra cuánto falta: «Mayorista:
    faltan {qty} → {price}/u».
  - Al llegar a la cantidad mínima, cada unidad pasa a cobrarse al precio
    mayorista: aparece «¡Precio mayorista aplicado!», el precio normal se
    muestra **tachado** y el total del carrito se recalcula al momento.
- La regla vive en `src/lib/pricing.ts` y la aplican **el servidor** al
  registrar el pedido (precios y cantidades reales contra la base de datos) y
  al venderlo, así que el dueño cobra exactamente lo que el comprador vio.

## Cómo funciona la moneda por producto

- El negocio define su **moneda por defecto** (CUP, USD o EUR) como hasta
  ahora: es la moneda con la que se crean sus productos nuevos.
- En el formulario de cada producto, el desplegable **«Moneda de venta»**
  permite elegir CUP, USD o EUR para ese producto concreto, y se puede
  cambiar en cualquier momento (también para el stock ya creado).
- Todos los lugares donde se muestra un precio (tarjetas, catálogo, carrito,
  barra flotante, mensaje de WhatsApp, bandeja de pedidos y diálogo para
  vender) usan la moneda de cada producto.
- Cuando un pedido mezcla monedas, los totales se agrupan: `1.500 CUP + $45`.
- Los productos anteriores a esta versión se migran solos a la moneda que
  tenía su negocio: no cambia nada para ellos hasta que el dueño edite la
  moneda del producto.

## Después del push: NO necesitas migración manual

La primera petición que llegue a la app ejecuta el auto-ajuste que ya usaba tu
proyecto: añade la **columna `currency`** a `Business` (rellenando los
negocios existentes con `CUP`) y las columnas nuevas de `Product`
(`currency`, `wholesaleQty`, `wholesalePrice`) de forma idempotente, igual que
la tabla `Order` y la columna `stock` de las versiones anteriores, en
PostgreSQL/Neon y en SQLite. Los productos existentes quedan con la moneda que
tenía su negocio y sin mayorista: no hay que rellenar nada a mano. Solo
asegúrate de que el despliegue haga `npm install` + `npm run build` como
siempre (el cliente de Prisma se regenera en el postinstall). Si prefieres
migrar a mano, `npx prisma db push` logra lo mismo.
