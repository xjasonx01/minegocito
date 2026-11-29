# Minegocito — Carrito, stock, bandeja de pedidos, moneda y accesibilidad

Con estos archivos tu app mantiene tres funcionalidades que trabajan juntas y
suma tres mejoras nuevas:

1. **Carrito de compras con pedido por WhatsApp** — el comprador arma su lista
   y la envía al dueño por WhatsApp.
2. **Stock por producto** — el dueño define cuántas unidades tiene de cada
   producto y el comprador no puede pasarse de esa cantidad.
3. **Bandeja de pedidos** — cada pedido queda registrado en la base de datos y
   el dueño lo marca como **concretado** (descuenta el stock) o **descartado**
   (no toca el stock).

Mejoras de esta versión:

- **Ver/ocultar la contraseña (icono de ojo)** — en cada campo de contraseña
  (acceso del dueño, acceso del desarrollador, crear cuenta de dueño y cambios
  de contraseña) hay un botón con icono de ojo que muestra u oculta lo que se
  está escribiendo.
- **Moneda de venta del negocio** — al crear (o editar) su negocio, el dueño
  elige en un desplegable si vende en **CUP**, **USD** o **EUR**. Todos los
  precios de su catálogo, carrito, pedidos y mensaje de WhatsApp se muestran
  en esa moneda (`1.000 CUP`, `$30`, `25 €`). Los negocios creados antes de
  esta versión quedan en CUP automáticamente.
- **Ajuste del pedido antes de descontar el stock** — al pulsar «Concretar»
  se abre un diálogo donde el dueño ve lo que el comprador pidió y ajusta lo
  que realmente vendió: cambia cantidades, quita productos o agrega otros del
  catálogo. Al aceptar, se descuenta del stock **exactamente esa lista** y el
  registro del pedido queda con esa lista final y su total.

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
   sus importes (en la moneda del negocio), total, comprador y nota.
3. El dueño decide con dos botones:
   - **«Concretar»** abre un diálogo para ajustar la venta: suma o resta
     cantidades (con el stock de referencia y la pista «Pidió: N»), quita
     productos del pedido y agrega otros desde el catálogo, con el total
     recalculado en vivo. Al pulsar **«Aceptar y descontar stock»**, la API
     valida la lista final y la descuenta en una transacción (un producto
     único pasa a 0 = agotado; el stock nunca queda negativo). El registro del
     pedido se guarda con esa lista final y su total. Solo se puede concretar
     una vez: si se pulsa de nuevo, la API lo rechaza para no descontar dos
     veces.
   - **«Descartar»**: el comprador finalmente no compró → el stock no cambia.
4. **Importante**: el pedido se guarda con nombre y precio del momento
   (snapshot). Si el dueño cambia precios o borra un producto después, el
   histórico del pedido no se altera. Si concretó y un producto ya no existe,
   los demás igual se descuentan.
5. Los precios y el tope de stock los recalcula **el servidor** al recibir el
   pedido: el comprador no puede enviar precios inventados ni cantidades por
   encima del stock disponible.

## Después del push: NO necesitas migración manual

La primera petición que llegue a la app ejecuta el auto-ajuste que ya usaba tu
proyecto: añade la **columna `currency`** a `Business` (rellenando los
negocios existentes con `CUP`) de forma idempotente, igual que la tabla
`Order` y la columna `stock` de la versión anterior, en PostgreSQL/Neon y en
SQLite. Solo asegúrate de que el despliegue haga `npm install` + `npm run
build` como siempre (el cliente de Prisma se regenera en el postinstall). Si
prefieres migrar a mano, `npx prisma db push` logra lo mismo.
