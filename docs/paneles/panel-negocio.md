# Panel del negocio (`apps/web`, `/panel`)

## 0. Ficha

| | |
|---|---|
| App | Dentro de la web (`apps/web`), rutas `/panel/…`; ver [arquitectura de los paneles](README.md) |
| Usuarios | Dueño y miembros del negocio (principalmente Administrador y Encargado de sucursal) |
| API | Las mismas rutas de negocio que usa la app POS (`x-business-id`, `x-branch-id`) |
| Depende de | B1 (sesión, negocio, sucursales); cada sección se conecta cuando su fase del backend está lista |
| Estado | P0 y N1–N11 hechos con datos simulados (N11: 2026-10-28) |

## 1. Objetivo

Que el dueño y sus encargados **administren el negocio desde la computadora**:
catálogo, stock, pedidos, ventas, caja, compras, clientes, equipo, tienda en
línea y reportes. Hace lo mismo que la app POS en la gestión, y además lo que
en un celular es incómodo: tablas grandes, cambios masivos, importar y
exportar, reportes con gráficos, imprimir etiquetas y documentos.

**La venta en mostrador sigue siendo de la app POS.** El panel no reemplaza al
POS: no cobra, no abre ni cierra caja y no usa la impresora Bluetooth.

## 2. Usuarios y acceso

- Entra cualquier persona con una membresía activa en el negocio
  (`/v1/me/memberships`). Inicia sesión igual que en la app: correo y
  contraseña (`POST /v1/auth/login`).
- Lo que ve cada uno depende de **sus permisos** (los mismos de
  [roles](../modulos/roles.md)): un menú o botón sin permiso no se muestra, y el
  servidor lo rechaza igual (D13).
- Si tiene varios negocios, elige uno (o cambia desde el menú de la cuenta).
- **PAN-R1** El negocio activo va en la URL (`/panel/<slug>/…`), así cada pestaña
  puede trabajar en un negocio distinto y los links se pueden compartir dentro
  del equipo.
- **PAN-R2** La sucursal activa se elige en la barra superior y viaja como
  `x-branch-id`. Solo aparecen las sucursales permitidas al miembro.
  "Todas las sucursales" está disponible para quien tiene acceso a todas,
  cuando el backend lo soporte (ver §7).
- **PAN-R3** Los datos sensibles siguen las mismas reglas que en la API: el
  costo y el margen solo aparecen con `product.view_cost` o
  `report.financial`.
- Un negocio suspendido muestra la pantalla "Negocio suspendido"
  (`businessSuspended`), igual que la app.

## 3. App POS y panel: quién hace qué

| Tarea | App POS | Panel |
|---|---|---|
| Vender en mostrador, pago dividido, comprobante impreso | ✔ | — |
| Abrir y cerrar caja, entradas y salidas de efectivo | ✔ | Solo consulta y control |
| Cobrar un pedido en línea (crea la venta) | ✔ | — (botón "Cobrar en el POS") |
| Escanear con la cámara, quitar fondo de fotos | ✔ | Lector de códigos USB |
| Cambio rápido de usuario con PIN | ✔ | — |
| Productos, variantes, fotos, categorías | ✔ | ✔ + cambios masivos, importar/exportar, etiquetas |
| Ingresos, ajustes y transferencias de stock | ✔ | ✔ + vista por sucursal en una sola tabla |
| Conteo de inventario con documento | — | ✔ (hoja imprimible y carga de conteo) |
| Bandeja de pedidos y estados | ✔ | ✔ (tablero en tiempo real) |
| Historial de ventas, anular | ✔ | ✔ |
| Devoluciones | ✔ | Pregunta abierta (§10) |
| Clientes, compras y proveedores | ✔ | ✔ |
| Sucursales, cajas, métodos de pago, tienda en línea | ✔ | ✔ |
| Equipo e invitaciones | ✔ | ✔ |
| Editar roles y permisos | ✔ | ✔ (matriz completa) |
| Reportes con gráficos y exportación a Excel/CSV | Resumen | ✔ |
| Auditoría de acciones sensibles | — | ✔ |
| Plan y suscripción del negocio | — | ✔ (B11) |

## 4. Mapa de navegación

```
/panel/ingresar                      Login (celular o Google)
/panel                               Elegir negocio (si hay varios)
/panel/<slug>                        Inicio
/panel/<slug>/pedidos                Bandeja y detalle de pedidos en línea
/panel/<slug>/ventas                 Historial, detalle, comprobante
/panel/<slug>/productos              Productos, detalle y formulario
/panel/<slug>/productos/categorias   Categorías
/panel/<slug>/inventario             Stock, ingresos, ajustes, movimientos
/panel/<slug>/inventario/transferencias
/panel/<slug>/inventario/conteos     Conteos CI-0001 (B10)
/panel/<slug>/inventario/reposicion   Stock mínimo y lista de reposición (B10)
/panel/<slug>/compras                Órdenes de compra, proveedores, cuentas por pagar
/panel/<slug>/clientes
/panel/<slug>/caja                   Cajas abiertas e historial de cierres
/panel/<slug>/reportes               Ventas, productos, margen, cajas, inventario, por pagar (B10)
/panel/<slug>/tienda-en-linea
/panel/<slug>/configuracion          Negocio, ajustes, sucursales y cajas, métodos de pago,
                                     equipo, roles, plan, auditoría
/panel/cuenta                        Mi perfil y mis negocios

/<slug>/admin                        En la tienda: redirige a /panel/<slug>
```

Barra lateral agrupada (Operación · Catálogo · Gestión · Configuración), barra
superior con negocio, sucursal, buscador global (`Ctrl + K`: productos,
ventas por número, clientes, pedidos), "Ver mi tienda" (abre `/<slug>`) y
campana de notificaciones.

## 5. Secciones

Cada tabla lista pantallas, permiso y API. La columna **Fase** indica cuándo
se puede conectar a la API real; antes se construye con datos simulados (ver
[README](README.md) §5).

### 5.1 Inicio — B5 (completo con B10)

| Bloque | Qué muestra | Permiso | API |
|---|---|---|---|
| Ventas del periodo | Hoy, 7 días, mes: ventas netas, cantidad, ticket promedio, comparación con el periodo anterior | `sale.view_all` | `/v1/sales/summary` |
| Por sucursal y método | Barras por sucursal (si hay 2+) y por método de pago | `report.sales` | Reportes (B10) |
| Margen | Margen bruto del periodo | `report.financial` | Reportes (B10) |
| Pedidos por atender | Nuevos, confirmados y listos, con acceso a la bandeja | `order.view` | `/v1/orders?status` |
| Cajas abiertas | Sucursal, caja, quién la abrió y desde cuándo | `cash.view_all_sessions` | `/v1/cash-sessions?status=open` |
| Bajo stock | Las variantes más urgentes y acceso a la lista de reposición | `product.view` | `/v1/products/low-stock` |
| Por pagar | Órdenes de compra que vencen esta semana (B9) | `purchase.view` | `/v1/payables` |

### 5.2 Pedidos en línea — B7

| Pantalla | Qué hace | Permiso | API |
|---|---|---|---|
| Tablero | Columnas Nuevo / Confirmado / Listo, en tiempo real (socket `order.created`, `order.updated`), aviso sonoro y del navegador | `order.view` | `/v1/orders`, socket `/realtime` |
| Historial | Tabla con entregados y cancelados; filtros de estado, fecha, sucursal, origen (web o importado de WhatsApp) | `order.view` | `/v1/orders?status&from&to&cursor` |
| Detalle | Cliente, líneas, total, método de pago elegido, recojo o envío, historial de estados, venta asociada | `order.view` | `/v1/orders/{id}` |
| Acciones | Confirmar, marcar listo, cancelar con motivo, editar líneas (nuevo o confirmado), WhatsApp al cliente (mensaje prellenado), imprimir el pedido | `order.manage` | `POST /v1/orders/{id}/status`, `PATCH /v1/orders/{id}` |

Cobrar un pedido crea una venta en una caja abierta, así que se hace en el POS
(D18). El panel muestra el estado "Listo para cobrar en el POS".

### 5.3 Ventas — B5

| Pantalla | Qué hace | Permiso | API |
|---|---|---|---|
| Historial | Filtros de fecha, sucursal, caja, cajero, método, estado, cliente y número; totales del filtro; exportar CSV | `sale.view_own` / `sale.view_all` | `/v1/sales?…&cursor` |
| Detalle | Líneas, descuento, pagos, cliente, cajero, sesión de caja, devoluciones, pedido de origen | idem | `/v1/sales/{id}` |
| Comprobante | Ver, imprimir (A4 u 80 mm) y enviar por WhatsApp | `sale.view_own` | `/v1/sales/{id}/receipt` |
| Anular | Con motivo, según las reglas del servidor (F5) | `sale.cancel` | `POST /v1/sales/{id}/cancel` |
| Devoluciones | Lista de devoluciones | `sale.view_all` | `/v1/returns` |

### 5.4 Productos y categorías — B2

| Pantalla | Qué hace | Permiso | API |
|---|---|---|---|
| Lista | Foto, nombre, categoría, precio vigente, stock, variantes, en línea, estado. Búsqueda (nombre, valor de variante, SKU, código), filtros (categoría, nivel de stock, en línea, archivados) | `product.view` | `/v1/products?q&categoryId&stockLevel&includeArchived&page` |
| Cambios masivos | Seleccionar varios: cambiar categoría, mostrar u ocultar en línea, archivar | `product.update` / `product.archive` | `PATCH /v1/products/{id}` (o un endpoint masivo, §7) |
| Formulario | Datos, fotos (arrastrar, ordenar, borrar), opciones y valores, **editor de variantes en tabla** (precio, costo, SKU, código de barras, foto), sugerir SKU, stock inicial por sucursal al crear | `product.create` / `product.update`; costo con `product.view_cost` | `POST`/`PUT /v1/products`, `/images`, `/suggest-sku` |
| Precios por sucursal | Tabla editable producto × sucursal | `product.branch_price` | `PUT /v1/branches/{id}/prices` |
| Etiquetas | Imprimir etiquetas con código de barras (PDF, cantidad por variante) | `product.view` | Se generan en el navegador |
| Importar / exportar | Plantilla Excel para cargar o actualizar productos; exportar el catálogo | `product.create` | Decisión abierta (§7) |
| Categorías | Crear, renombrar, ordenar arrastrando, archivar y restaurar, con conteo de productos | `category.manage` | `/v1/categories`, `PUT /v1/categories/order` |

### 5.5 Inventario — B3 (conteos y stock mínimo en B10)

| Pantalla | Qué hace | Permiso | API |
|---|---|---|---|
| Stock | Una fila por variante; columnas por sucursal (con `stock.view_all_branches`) o solo la sucursal activa; filtros bajo stock y agotado | `product.view`, `stock.view_all_branches` | `/v1/products`, `/v1/stock?variantIds` |
| Ingreso de mercadería | Varias líneas buscando o escaneando con lector USB, costo opcional, proveedor o nota | `stock.receive` | `POST /v1/stock-movements` (`kind: receipt`) |
| Ajuste | Agregar, quitar o contar, con motivo | `stock.adjust` | `POST /v1/stock-movements` (`kind: adjustment`) |
| Movimientos | Historial con filtros (producto, tipo, fechas) y link al documento de origen; exportar | `stock.movements_view` | `/v1/stock-movements?…&cursor` |
| Transferencias | Crear, enviar, recibir (con faltantes), cancelar; entrantes y salientes | `stock.transfer_send` / `stock.transfer_receive` | `/v1/stock-transfers…` |
| Conteos (B10) | Documento CI-0001: elegir alcance, imprimir hoja, cargar lo contado, revisar diferencias y aplicar | `stock.count` / `stock.count_apply` | B10 |
| Stock mínimo y reposición (B10) | Editar mínimo por variante y sucursal; lista de reposición → orden de compra o WhatsApp al proveedor | `stock.adjust` | `PATCH /v1/stock/{variantId}/min` |

### 5.6 Compras y proveedores — B9

| Pantalla | Qué hace | Permiso | API |
|---|---|---|---|
| Proveedores | Lista, crear, editar, desactivar | `supplier.manage` | `/v1/suppliers` |
| Órdenes de compra | Lista con filtros (estado, pago, proveedor, sucursal, fechas); formulario con líneas; confirmar; cancelar | `purchase.view` / `create` / `confirm` / `cancel` | `/v1/purchase-orders…` |
| Recepción | Cantidades por línea (recepción parcial) | `purchase.receive` | `POST …/receipts` |
| Pagos | Abonos con método y referencia | `purchase.pay` | `POST …/payments` |
| Cuentas por pagar | Saldos por proveedor y vencimiento | `purchase.view` | `/v1/payables` |
| Documento | PDF de la orden y envío por WhatsApp | `purchase.view` | En el navegador |

"Pagar desde caja" necesita una sesión de caja abierta: en el panel se elige
una caja abierta de las sucursales donde la persona tiene `cash.movement`; si
no, el pago en efectivo queda registrado fuera de caja (decidido en N9, BN24).

### 5.7 Clientes — B6

| Pantalla | Qué hace | Permiso | API |
|---|---|---|---|
| Lista | Nombre, celular, documento, total gastado, compras, última compra; búsqueda; exportar | `customer.view` | `/v1/customers?q&page` |
| Detalle | Datos, historial de ventas y pedidos, WhatsApp | `customer.view` (+ `sale.view_all`, `order.view`) | `/v1/customers/{id}`, `/sales`, `/orders` |
| Crear, editar, borrar | Con las reglas CLI-R1 a CLI-R3 | `customer.manage` | `POST`/`PATCH`/`DELETE /v1/customers` |

### 5.8 Caja — B4

| Pantalla | Qué hace | Permiso | API |
|---|---|---|---|
| Cajas abiertas | En vivo: sucursal, caja, quién, desde cuándo, monto inicial, ventas por método y efectivo esperado | `cash.view_all_sessions` (+ `cash.view_expected`) | `/v1/cash-sessions?status=open`, `/summary` |
| Historial de cierres | Esperado, contado y diferencia (resaltada); filtros de sucursal, caja, persona y fechas | `cash.view_all_sessions` | `/v1/cash-sessions?registerId&from&to&status` |
| Detalle de sesión | Resumen congelado (`close_snapshot`), ventas, movimientos con foto del comprobante | idem | `/v1/cash-sessions/{id}`, `/movements` |

### 5.9 Reportes — B10

Filtros comunes: rango de fechas (en la zona del negocio, REP-R1), sucursal,
agrupación (día, semana, mes). Todos se exportan a CSV y Excel.

| Reporte | Permiso |
|---|---|
| Ventas por periodo, sucursal, método de pago, vendedor y categoría | `report.sales` |
| Productos y variantes más vendidos (unidades y monto) | `report.sales` |
| Margen bruto | `report.financial` |
| Cierres de caja y diferencias | `report.sales` |
| Valor del inventario por sucursal | `report.financial` |
| Cuentas por pagar | `report.financial` |

### 5.10 Tienda en línea — B7

| Pantalla | Qué hace | Permiso | API |
|---|---|---|---|
| Configuración | Habilitar, frase, banner, WhatsApp, nota de envío, sucursal que despacha, pedidos fuera de horario, mostrar agotados | `store.settings` | `GET/PATCH /v1/online-store` |
| Sucursales en línea | Vende en línea, recojo, envío y horario de cada sucursal | `branch.manage` | `PATCH /v1/branches/{id}`, `PUT …/opening-hours` |
| Compartir | Link de la tienda, copiar, póster QR imprimible (A4 o A5), abrir la tienda | `store.settings` | En el navegador |
| Productos en línea | Acceso a Productos filtrado por "en línea" | `product.update` | — |

### 5.11 Configuración — B1, B4, B8 y B11

| Pantalla | Qué hace | Permiso | API | Fase |
|---|---|---|---|---|
| Negocio | Nombre, tipo, departamento, ciudad, logo, NIT, slug (avisa que cambia el link de la tienda) | `business.update` | `GET/PATCH /v1/business` | B1 ✔ |
| Ajustes | Actualización del costo, días para devolver, umbral de bajo stock, vender sin sesión de caja | `business.settings` | `/v1/business/settings` | B1 ✔ |
| Sucursales y cajas | Lista, crear, editar, principal, activar o desactivar, horarios, cajas | `branch.manage`, `cash_register.manage` | `/v1/branches…`, `/v1/cash-registers/{id}` | B1 ✔ |
| Métodos de pago | Crear, editar, ordenar, activar, imagen del QR, datos para la web, pide referencia | `payment_method.manage` | `/v1/payment-methods…` | B4 |
| Equipo | Miembros, agregar por correo con contraseña temporal, restablecer contraseña, rol y sucursales, suspender, quitar | `member.*` | `/v1/members…` | B8 |
| Roles | Lista; matriz de permisos agrupada por módulo, con alcance (negocio o sucursal) y marca de sensibles; crear desde plantilla; borrar | `role.manage` | `/v1/roles`, `/v1/permissions` | B8 (lectura con B1) |
| Plan y suscripción | Estado y días de prueba, plan, próximo pago y cómo pagar (QR, cuenta, WhatsApp de Cumavi), informar un pago con referencia o foto, cobros; aviso arriba del panel | dueño | BN10, BN30 (§7.11) | B11 |
| Auditoría | Acciones sensibles (anulaciones, ajustes, cambios de rol y de equipo) con filtros | nuevo permiso, §7 | §7 | B8 |

### 5.12 Cuenta y notificaciones

- Mi perfil (nombre, avatar), mis negocios, cerrar sesión (`/v1/me`,
  `/v1/auth/sign-out`).
- Campana con la bandeja de notificaciones (`/v1/notifications`, B7).

## 6. Comportamiento común

- **Tablas:** paginación del servidor (página o cursor según el endpoint),
  orden, columnas visibles, filtros que se guardan en la URL (un filtro se
  puede compartir con un link).
- **Formularios:** validación con las mismas reglas que el backend (largos,
  celular boliviano, NIT); el error del servidor (`code`) se muestra en el
  campo cuando trae `details.fields`.
- **Escrituras:** UUID v7 y `Idempotency-Key` como la app; el botón se bloquea
  mientras se guarda y un reintento no duplica.
- **Formatos:** montos en Bs con 2 decimales, fechas en `America/La_Paz`
  (o la zona del negocio), textos en `messages/es.json`.
- **Estados vacíos, de carga y de error** en cada pantalla; nada de botones
  muertos (misma regla que el roadmap de la app).
- **Diseño:** escritorio primero (1280 px), usable en tablet; en celular se ve
  bien pero el POS sigue siendo la herramienta del celular.

## 7. Lo que el panel necesita del backend

Además de los endpoints ya definidos en `docs/modulos/*`:

| # | Pedido | Por qué | Fase |
|---|---|---|---|
| BN1 | `CORS_ORIGINS` con el dominio de la web | El navegador llama directo a la API | B1 |
| BN2 | ~~`device.platform = web` en `/auth/firebase`~~ Hecho: `/auth/login` acepta `device.platform = web` sin `fcmToken` | Sesión desde el navegador | B1 |
| BN3 | Ventana de gracia corta (10–30 s) al reusar un refresh token, o aceptar que el panel serialice el refresh entre pestañas | Dos pestañas que refrescan a la vez no deben revocar toda la familia (AUT-R3) | B1 |
| BN4 | Listados de ventas, pedidos, sesiones de caja y movimientos sin `x-branch-id` (todas las sucursales permitidas) o con `branchId` como filtro | Vista de todo el negocio para el dueño | B4–B7 |
| BN5 | Resumen del dashboard por sucursal en una sola llamada | Inicio con varias sucursales | B5/B10 |
| BN6 | `GET /v1/audit-logs?group&from&to&cursor` del negocio y permiso `audit.view` (negocio, módulo Equipo) | Pantalla de auditoría; el panel ya lo tiene en su catálogo (N8) | B8 |
| BN7 | Cambios masivos de productos (`PATCH /v1/products` con ids) | Evitar N llamadas | B2 |
| BN8 | Importar productos (Excel/CSV) con validación previa y reporte de errores | Decisión abierta "Importar productos desde Excel" | B2 o B10 |
| BN9 | Exportaciones CSV/Excel de reportes generadas en el servidor | Volúmenes grandes | B10 |
| BN10 | Plan, estado y cobros del negocio (`GET /v1/business/subscription` para el dueño y `/status` para todos, §7.11) | Pantalla de plan y aviso del panel | B11 |
| BN11 | Slugs reservados al registrar o editar un negocio (`panel`, `admin`, `api`, `ingresar`, `cuenta`, `ayuda`, `soporte`, `tienda`, `tiendas`, `_next`) → `slugTaken` o un código nuevo `slugReserved` | El panel vive en `/panel` dentro de la misma web que las tiendas (`/<slug>`) | B1 |
| BN12 | El detalle del producto trae `branchPrices: [{branchId, variantId, price}]` de las sucursales del miembro, y los ítems de la lista traen `stockLevel` con el umbral del negocio | Precios por sucursal y filtro de stock sin llamadas extra | B2 |
| BN13 | `GET /v1/stock?q&categoryId&stockLevel&allBranches&page&limit` → una fila por variante con `{productId, productName, variantId, variantLabel, categoryId, sku, barcode, imageUrl, unitCost?, stock, stockLevel, stockByBranch?}` | Pantalla de stock y buscador de los formularios de inventario sin pedir cada producto | B3 |
| BN14 | Quien tiene `stock.transfer_send` necesita ver las sucursales activas del negocio (id y nombre) aunque no trabaje en ellas, para elegir el destino | Hoy `GET /v1/branches` sin `branch.manage` devuelve solo las del miembro | B3 |
| BN15 | `GET /v1/cash-sessions` con el filtro `withDifference` y cada ítem con `branchId`, `cashRegisterName`, `openedBy`, `closedBy` y el resumen (`summary` con `sales.total` y `refunds.total`) | Historial de cierres con totales sin pedir cada sesión | B4 |
| BN16 | `GET /v1/sales` responde también `totals: {count, total, refunded, net}` de todo lo filtrado (no solo de la página), y acepta `cashRegisterId` | Totales del historial sin bajar todas las páginas | B5 |
| BN17 | `GET /v1/sales/summary?from&to&previousFrom&previousTo` → `{current: {count, net, average}, previous: {…}}` | Inicio compara con el periodo anterior en una sola llamada | B5 |
| BN18 | `GET /v1/orders?status=open` (nuevos, confirmados y listos) y cada ítem con `units` y `firstLines` | El tablero sale de una sola llamada sin pedir cada detalle | B7 |
| BN19 | `GET /v1/customers/{id}/orders` de todas las sucursales | La ficha del cliente muestra sus pedidos | B7 |
| BN20 | Socket `order.created` y `order.updated` por sucursal también para la web (`/v1/ws` con el token del panel) | El tablero hoy se actualiza cada 15 s; con el socket, al instante | B7 |
| BN21 | `GET /v1/suppliers` con `includeInactive` y, por proveedor, `orderCount` y `due` | Lista de proveedores con su saldo sin pedir las órdenes | B9 |
| BN22 | `GET /v1/purchase-orders` con `q`, `page` y `limit`, y cada ítem con `units`, `unitsReceived`, `total`, `paid` y `paymentStatus` | La lista de órdenes sale de una sola llamada | B9 |
| BN23 | Al cerrar una OC con pendientes (COM-R6), el total pasa a ser lo recibido; cerrar o cancelar se rechaza con `paidMoreThanReceived` si lo pagado supera eso | COM-R6 no dice qué pasa con el total ni con los anticipos | B9 |
| BN24 | Pago a proveedor desde una caja abierta de cualquier sucursal donde la persona tenga `cash.movement` (COM-R8), no solo la de la sesión propia | El panel paga desde la caja de la sucursal que recibió la mercadería | B9 |
| BN25 | `GET /v1/stock` con `minStock` por fila, `stockLevel` según ese mínimo y los filtros `needsRestock` y `variantIds` | Lista de reposición y orden de compra armada desde ella | B10 |
| BN26 | `/v1/inventory-counts` (lista, detalle, crear, guardar líneas, aplicar, cancelar) con las reglas INV-R10 a INV-R13 | Conteos CI-0001 del panel (y de la app) | B10 |
| BN27 | `/v1/reports/{sales,products,margin,cash,inventory,payables}` con `from`, `to`, `branchId` y `groupBy` | Pestañas de Reportes sin bajar todas las ventas | B10 |
| BN28 | `unitCost` en cada línea de la venta (el guardado al vender) con `product.view_cost` | Margen por producto y por periodo | B5/B10 |
| BN29 | `supplierName` en los movimientos de un ingreso con `supplierId` | El historial de movimientos muestra el proveedor | B3/B9 |
| BN30 | `POST /v1/business/subscription/payment-reports` con la foto del comprobante (§7.11) | El dueño informa su pago y el equipo lo confirma en el superadmin | B11 |

### 7.1 Contratos que usa N1 (propuestos sobre B1)

Así consume hoy el panel las rutas de B1 (tipos en
`apps/web/src/panel/features/{settings,branches,roles}/domain`). Si B1 responde
distinto, se ajustan esos tipos y los repositorios HTTP; las pantallas no
cambian.

- `GET/PATCH /v1/business` →
  `{id, slug, name, type, department, city, taxId, logoUrl, status}`. El PATCH
  manda solo lo que cambió (`name`, `type`, `department`, `city`, `taxId` o
  `null`, `slug`, `logoFileId` o `null`) y espera el perfil actualizado.
- `POST /v1/files?purpose=logo` (multipart, campo `file`) → `{id, url}`; luego
  `PATCH /v1/business {logoFileId}`.
- `GET/PATCH /v1/business/settings` →
  `{costUpdateMode: last|average|manual, returnWindowDays, lowStockThreshold, allowSaleWithoutSession}`.
- `GET /v1/branches` → `[{id, name, code, department, city, zone, address, phone, whatsapp, isActive, isDefault, sellsOnline, pickupEnabled, deliveryEnabled}]`
  (sin `x-branch-id`). Sin `branch.manage`, solo las sucursales del miembro.
- `GET /v1/branches/{id}` → lo mismo más
  `openingHours: [{weekday 1–7, opens "HH:mm", closes "HH:mm"}]` y
  `cashRegisters: [{id, branchId, name, isActive, openSession: {openedAt, openedBy} | null}]`.
- `POST /v1/branches` y `PATCH /v1/branches/{id}` → el detalle anterior. El
  PATCH lleva también `isActive`, `isDefault`, `sellsOnline`, `pickupEnabled` y
  `deliveryEnabled`.
- `PUT /v1/branches/{id}/opening-hours` con `{openingHours: [...]}` → el
  horario guardado (`invalidOpeningHours` si hay tramos inválidos o cruzados).
- `POST /v1/branches/{id}/cash-registers {name}` y
  `PATCH /v1/cash-registers/{id} {name?, isActive?}`: el panel manda
  `x-branch-id` con la sucursal de la caja, porque `cash_register.manage` es
  un permiso de sucursal.
- `GET /v1/roles` → `[{id, name, description, templateKey, isSystem, permissionKeys[], memberCount}]`.
  Las etiquetas de los permisos están en el panel (`panel.permissions`), así que
  `GET /v1/permissions` no es necesario para N1.
- Códigos de error que el panel muestra: `slugTaken`, `slugReserved`,
  `branchNameTaken`, `branchCodeTaken`, `lastActiveBranch`,
  `defaultBranchRequired`, `cashSessionHasPendingWork`, `invalidOpeningHours`,
  `cashRegisterNameTaken`, `fileTooLarge`, `unsupportedFileType`.

### 7.2 Contratos que usa N2 (propuestos sobre B2)

Tipos en `apps/web/src/panel/features/catalog/domain`. Todo con `x-business-id`;
las rutas de productos mandan además la sucursal activa (stock y precio de esa
sucursal).

- `GET /v1/categories?includeArchived` →
  `[{id, name, sortOrder, isArchived, productCount}]`; `POST {name}`,
  `PATCH /v1/categories/{id} {name? | isArchived?}`,
  `PUT /v1/categories/order {ids}` con todos los ids no archivados (CAT-R5).
- `GET /v1/products?q&categoryId&stockLevel=low|out&showOnline&includeArchived&page&limit`
  → `{items: [{id, name, categoryId, salePrice, costPrice?, hasVariants, variantCount, isActive, showOnline, sku, barcode, imageUrl, stock, stockLevel}], total, page, limit}`.
  `salePrice` es el precio vigente en la sucursal.
- `GET /v1/products/{id}` →
  `{id, name, slug, categoryId, description, salePrice, costPrice?, hasVariants, isActive, showOnline, sku, barcode, images: [{id, url}], options: [{name, values}], variants: [{id, key, optionValues, price, costPrice?, stock, imageId, sku, barcode, isActive}], stock, stockLevel, createdAt}`
  y, propuesto, `branchPrices` (BN12).
- `POST /v1/products` y `PUT /v1/products/{id}` con
  `{name, categoryId, description, salePrice, costPrice?, showOnline, sku, barcode, options, variants: [{id?, key, optionValues, price, costPrice?, imageId, sku, barcode, isActive}]}`;
  al crear, `initialStock: [{branchId, variantKey, quantity}]` (`default` para
  un producto simple). `costPrice` solo va si el miembro tiene
  `product.view_cost`.
- Fotos: `POST /v1/products/{id}/images` (multipart, `file`) → `{id, url}`,
  `DELETE /v1/products/{id}/images/{imageId}` y
  `PUT /v1/products/{id}/images/order {ids}`. Una variante con foto nueva se
  guarda en un segundo `PUT` del producto, cuando la foto ya tiene id.
- `PATCH /v1/products/{id} {categoryId? | showOnline? | isActive?}` para los
  cambios masivos, uno por producto hasta BN7.
- `GET /v1/products/suggest-sku?categoryId` → `{sku}`.
- `PUT /v1/branches/{id}/prices` con
  `[{productId, variantId | null, price | null}]` (`null` quita el precio) y
  `x-branch-id` de esa sucursal.
- Códigos de error que el panel muestra: `productNotFound`,
  `productCodeTaken` (con `details.code`), `productCodeRepeated`,
  `productNameTooShort`, `categoryRequired`, `invalidSalePrice`,
  `negativeCostPrice`, `incompleteVariantOptions`, `invalidSku`,
  `invalidBarcode`, `categoryNotFound`, `categoryNameTaken`,
  `categoryNameInvalid`, `variantNotFound`.

### 7.3 Contratos que usa N3 (propuestos sobre B3)

Tipos en `apps/web/src/panel/features/inventory/domain`. Todas las rutas
mandan la sucursal activa (`x-branch-id`).

- `GET /v1/stock?…` (BN13) para la pantalla de stock y para buscar o
  escanear productos en los formularios. `stockByBranch` solo con
  `allBranches=true` y `stock.view_all_branches`.
- `POST /v1/stock-movements` con `Idempotency-Key`:
  `{kind: receipt | adjustment, note?, lines: [{id, variantId, delta? | countedQuantity?, reason?, unitCost?}]}`
  → los movimientos creados. Un producto simple usa el id de su variante
  por defecto.
- `GET /v1/stock-movements?productId&variantId&type&from&to&cursor&limit` →
  `{items: [{id, type, productId, productName, variantId, variantLabel, delta, stockAfter, reason, note, unitCost?, sourceId, sourceNumber, userName, createdAt}], nextCursor}`.
  `from` y `to` son fechas `YYYY-MM-DD` de Bolivia, inclusivas;
  `sourceNumber` es el número del documento (`V-000123`, `TR-0001`).
- `GET /v1/stock-transfers?status&direction=in|out` y
  `GET /v1/stock-transfers/{id}` →
  `{id, number, status, fromBranchId, toBranchId, note, lines: [{variantId, productId, productName, variantLabel, sku, quantitySent, quantityReceived}], createdBy, createdAt, sentAt, receivedAt, receivedBy}`.
  Los borradores de otra sucursal no se listan en el destino.
- `POST /v1/stock-transfers` (`{toBranchId, note?, lines: [{variantId, quantity}]}`),
  `/send`, `/cancel` y `/receive` (`{lines: [{variantId, quantityReceived}], note?}`),
  cada uno → la transferencia actualizada.
- Códigos de error que el panel muestra: `insufficientStock` (con
  `details: [{variantId, available, requested}]`), `noStockChange`,
  `invalidStockQuantity`, `adjustmentReasonRequired`, `emptyGoodsReceipt`,
  `transferSameBranch`, `invalidTransferTransition`, `variantNotFound` y dos
  nuevos propuestos: `emptyStockLines` (ajuste o transferencia sin líneas) y
  `transferNotFound` (404).

### 7.4 Contratos que usa N4 (propuestos sobre B4)

Tipos en `apps/web/src/panel/features/{payment-methods,cash}/domain`.

- `GET /v1/payment-methods?includeInactive=true` →
  `[{id, name, type, isCash, isActive, showOnline, requiresReference, details, qrUrl, sortOrder}]`.
  `POST {name, type, showOnline, requiresReference, details}`,
  `PATCH /{id}` con esos campos (menos `type`), `isActive` y `qrFileId: null`
  para quitar el QR, `PUT /order {ids}` con todos los ids y
  `POST /{id}/qr` (multipart, `file`) → el método actualizado.
- `GET /v1/cash-sessions?status&registerId&from&to&withDifference&cursor&limit`
  (con `x-branch-id`) → `{items: [CashSession], nextCursor}`, donde
  `CashSession = {id, branchId, cashRegisterId, cashRegisterName, status, openedAt, openedBy, openingAmount, closedAt, closedBy, countedAmount, expectedAmount, difference, note, summary}`.
  `from` y `to` filtran por el día de apertura en Bolivia.
- `GET /v1/cash-sessions/{id}/summary` →
  `{sales: {count, total, byMethod: [{methodId, name, type, isCash, amount, count}]}, refunds: {…igual}, cashIn, cashOut, expectedAmount?}`
  para las sesiones abiertas (el panel la pide por cada caja abierta, cada
  30 segundos).
- `GET /v1/cash-sessions/{id}` y `GET /v1/cash-sessions/{id}/movements` →
  `[{id, type: in | out, amount, reason: change_fund | expense | withdrawal | supplier_payment | other, description, photoUrl, userName, createdAt}]`.
  El panel manda la sucursal de la sesión, aunque no sea la activa.
- Códigos de error que el panel muestra: `paymentMethodNotFound`,
  `paymentMethodNameTaken`, `paymentMethodRequired` y tres nuevos propuestos:
  `paymentMethodNameInvalid` (nombre de 2 a 40 caracteres),
  `cashMethodExists` (PAG-R2, crear un segundo método de efectivo) y
  `cashSessionNotFound` (404).

### 7.5 Contratos que usa N5 (propuestos sobre B5)

Tipos en `apps/web/src/panel/features/sales/domain`. Todas las rutas mandan la
sucursal activa.

- `GET /v1/sales?from&to&paymentMethodId&status&cashRegisterId&number&cursor&limit`
  (`to` exclusivo; el panel suma un día a su fecha "hasta") →
  `{items: [{id, number, soldAt, cashRegisterName, cashierName, customerName, status, total, refunded, units, methods: [{name, type}]}], nextCursor, totals}` (BN16).
- `GET /v1/sales/{id}` →
  `{id, number, branchId, cashRegisterId, cashRegisterName, cashSessionId, cashSessionOpen, soldAt, cashierName, customerName, customerPhone, note, status, subtotal, discount, total, refunded, lines: [{id, productId, productName, variantId, variantLabel, sku, quantity, unitPrice, discountShare, total, returnedQuantity}], payments: [{id, paymentMethodId, name, type, isCash, amount, tendered, reference}], returns: [SaleReturn], cancelledAt, cancelledBy, cancelReason, orderNumber}`.
  `cashSessionOpen` permite explicar VEN-R8 antes de intentar anular.
- `POST /v1/sales/{id}/cancel {reason}` con `Idempotency-Key` → la venta.
- `GET /v1/sales/{id}/receipt` →
  `{business: {name, taxId, logoUrl}, branch: {name, address, city, phone, whatsapp}, sale}`.
- `GET /v1/sales/summary` (BN17) y `GET /v1/returns?from&to&cursor&limit` →
  `{items: [{id, saleId, saleNumber, createdAt, userName, reason, refundMethodName, refundAmount, lines: [{saleLineId, productName, variantLabel, quantity, amount, restock}]}], nextCursor}`.
- Códigos de error que el panel muestra: `saleNotFound`,
  `saleAlreadyCancelled`, `saleHasReturns`, `saleCancelWindowClosed`,
  `reasonRequired`.

### 7.6 Contratos que usa N6 (propuestos sobre B6)

Tipos en `apps/web/src/panel/features/customers/domain`. Los clientes son del
negocio: no hace falta `x-branch-id`.

- `GET /v1/customers?q&sort=recent|spent|name&page&limit` →
  `{items: [Customer], total, page, limit}` con
  `Customer = {id, name, phone, email, documentNumber, invoiceName, address, note, source: pos | panel | online_order, createdAt, totals: {spent, purchases, lastPurchaseAt}}`.
  `q` busca en nombre, celular, documento y email. Se propone `sort`
  (no está en clientes.md).
- `POST /v1/customers {id, name, phone, email, documentNumber, invoiceName, address, note}`
  (idempotente por `id`), `PATCH /v1/customers/{id}` con los campos que
  cambian y `DELETE /v1/customers/{id}` (lógico).
- `GET /v1/customers/{id}/sales?cursor` → `{items, nextCursor}` con los ítems
  del historial de ventas más `branchId`, de todas las sucursales.
- `Sale.customerId` en el detalle de la venta, para ir al cliente.
- Códigos de error que el panel muestra: `customerNotFound`,
  `customerPhoneTaken`, `invalidMobileNumber` y uno nuevo propuesto:
  `customerNameTooShort`.

### 7.7 Contratos que usa N7 (propuestos sobre B7)

Tipos en `apps/web/src/panel/features/{orders,online-store}/domain`.

- `GET /v1/orders?status=open|new|confirmed|ready|delivered|cancelled&customerId&from&to&cursor&limit`
  (con `x-branch-id`) → `{items: [OrderSummary], nextCursor}`, donde el
  ítem es el pedido sin `lines` ni `history`, más `units` y `firstLines`
  (BN18).
- `GET /v1/orders/{id}` →
  `{id, number, branchId, status, fulfillment, source: web | whatsapp_import, customer: {name, phone, address, note}, customerId, paymentMethod: {id, name, type}, lines: [{id, productId, productName, variantId, variantLabel, sku, imageUrl, quantity, unitPrice, total}], subtotal, deliveryFee, total, createdAt, updatedAt, history: [{from, to, at, by, note}], saleId, saleNumber, cancelReason}`.
  `by` es `null` cuando lo hizo el cliente; una edición se guarda con
  `from = to`.
- `POST /v1/orders/{id}/status {to: confirmed | ready | cancelled, note?, deliveryFee?}`
  (`note` obligatoria al cancelar, `deliveryFee` al confirmar un envío) y
  `PATCH /v1/orders/{id} {lines: [{id, quantity}], deliveryFee, note?}` →
  el pedido.
- `GET/PATCH /v1/online-store` →
  `{enabled, tagline, bannerUrl, whatsapp, deliveryNote, deliveryBranchId, acceptOrdersWhenClosed, showOutOfStock}`;
  `bannerFileId: null` quita la portada y `POST /v1/online-store/banner`
  (multipart, `file`) la sube.
- Vende en línea, recojo y envíos por sucursal usan el `PATCH /v1/branches/{id}`
  de N1.
- Códigos de error que el panel muestra: `orderNotFound`,
  `invalidOrderTransition`, `reasonRequired` y dos nuevos propuestos:
  `emptyOrder` (editar y dejarlo sin productos) e `invalidDeliveryFee`.

### 7.8 Contratos que usa N8 (propuestos sobre B8)

Tipos en `apps/web/src/panel/features/{team,roles,audit}/domain`.

- `GET /v1/members` →
  `[{id, userId, name, phone, role: {id, name}, isOwner, allBranches, branchIds, status: active | suspended, joinedAt}]`
  (`id` es el de la membresía).
- `GET /v1/members/invitations` →
  `[{id, phone, role: {id, name}, allBranches, branchIds, invitedBy, createdAt, expiresAt}]`,
  pendientes y vencidas; `POST {phone, roleId, allBranches, branchIds}`
  (reemplaza la pendiente del mismo celular) y `DELETE /{id}`.
- `PATCH /v1/members/{id} {roleId?, allBranches?, branchIds?, status?}` y
  `DELETE /v1/members/{id}`.
- `POST /v1/roles {name, description, permissionKeys}`,
  `PATCH /v1/roles/{id}` con esos campos y `DELETE /v1/roles/{id}`; la lista
  sigue siendo la de N1 con `memberCount` (suspendidos incluidos).
- `GET /v1/audit-logs` (BN6) →
  `{items: [{id, at, action, actorName, branchId, target, targetPath, note, amount, quantity, from, to}], nextCursor}`.
  `action` es uno de `member.invited`, `member.role_changed`,
  `member.suspended`, `member.reactivated`, `member.removed`,
  `role.created`, `role.updated`, `role.deleted`, `sale.cancelled`,
  `sale.returned`, `stock.adjusted`, `cash.closed_with_difference`,
  `payment_method.updated`, `customer.deleted`; `group` filtra por `team`,
  `sales`, `inventory`, `cash` o `settings`. `targetPath` es la ruta del
  panel (`ventas/<id>/`); si no le conviene al backend, el panel la arma con
  el tipo y el id del registro.
- Códigos de error que el panel muestra: `lastOwnerCannotLeave`,
  `invitationExpired`, `invalidMobileNumber`, `roleInUse`, `roleNameTaken`,
  `systemRoleCannotBeDeleted` y nuevos propuestos: `alreadyMember`,
  `branchesRequired`, `memberNotFound`, `invitationNotFound`, `roleNotFound`,
  `roleNameInvalid`, `rolePermissionsRequired`.

### 7.9 Contratos que usa N9 (propuestos sobre B9)

Tipos en `apps/web/src/panel/features/purchases/domain`. Montos en Bs con
dos decimales, fechas sin hora en `YYYY-MM-DD`.

- `GET /v1/suppliers?includeInactive` (BN21) →
  `[{id, name, taxId, contactName, phone, email, address, note, isActive, createdAt, orderCount, due}]`;
  `POST {id, name, taxId, contactName, phone, email, address, note}` y
  `PATCH /{id}` con esos campos o `isActive`.
- `GET /v1/purchase-orders?q&status&paymentStatus&supplierId&branchId&from&to&page&limit`
  (BN22) → `Page` de
  `{id, number, status, paymentStatus, supplierId, supplierName, branchId, total, paid, units, unitsReceived, expectedDate, dueDate, createdAt}`;
  `q` busca en el número y el nombre del proveedor.
- `GET /v1/purchase-orders/{id}` →
  `{id, number, status, paymentStatus, supplierId, supplierName, supplierPhone, branchId, lines: [{id, variantId, productId, productName, variantLabel, sku, quantity, unitCost, discount, quantityReceived}], subtotal, discount, tax, total, paid, expectedDate, dueDate, note, closedWithPending, cancelReason, createdBy, createdAt, confirmedAt, confirmedBy, closedAt, closedBy, receipts: [{id, lines: [{orderLineId, quantity}], note, userName, createdAt}], payments: [{id, paymentMethodId, methodName, amount, reference, cashSessionId, cashRegisterName, userName, createdAt}]}`.
- `POST /v1/purchase-orders` y `PUT /{id}` (borrador) con
  `{supplierId, branchId, expectedDate, dueDate, note, discount, tax, lines: [{id, variantId, quantity, unitCost, discount}]}`;
  el `id` de cada línea viene del cliente. El descuento de línea es en Bs
  sobre toda la línea.
- `POST /{id}/confirm`, `POST /{id}/receipts {id, lines, note}` con la
  sucursal activa, `POST /{id}/cancel {reason}` y
  `POST /{id}/payments {id, paymentMethodId, amount, reference?, fromCashSessionId?}`;
  todos responden la orden completa.
- `GET /v1/payables` →
  `[{supplierId, supplierName, supplierPhone, due, overdue, nextDueDate, orders: [{id, number, branchId, total, paid, due, dueDate}]}]`,
  lo más urgente primero.
- La auditoría (BN6) suma `purchase.confirmed`, `purchase.cancelled`,
  `purchase.closed` y `purchase.paid` en el grupo `purchases`.
- Códigos de error que el panel muestra: `supplierNotFound`,
  `purchaseOrderNotFound`, `supplierNameTaken`, `invalidPurchaseTransition`,
  `receiveQuantityExceeded`, `paymentExceedsDue`, `cashSessionNotOpen`,
  `insufficientCash`, `emptyGoodsReceipt`, `paymentMethodNotFound`,
  `reasonRequired` y nuevos propuestos: `supplierNameInvalid`,
  `supplierInactive`, `emptyPurchaseOrder`, `invalidDiscount`,
  `invalidAmount`, `paymentReferenceRequired`, `paidMoreThanReceived` (BN23).

### 7.10 Contratos que usa N10 (propuestos sobre B10)

Tipos en `apps/web/src/panel/features/reports/domain/report.ts` y
`apps/web/src/panel/features/inventory/domain/{stock,count}.ts`.

- `GET /v1/reports/sales?from&to&branchId&groupBy=day|week|month` (BN27) →
  `{totals: {count, gross, discounts, refunds, net, average, units, cancelledCount, cancelledTotal}, series: [{period, count, net}], byBranch: [{branchId, count, net}], byMethod: [{name, type, count, amount}], bySeller: [{name, count, net}], byCategory: [{categoryId, name, units, net}]}`.
  `period` es el día, el lunes de la semana o `YYYY-MM`; la serie trae
  también los periodos sin ventas. `byMethod.amount` es lo cobrado menos lo
  devuelto con ese método.
- `GET /v1/reports/products?from&to&branchId&sort=units|net|margin` →
  `[{productId, productName, variantId, variantLabel, sku, categoryName, units, net, cost?, margin?}]`;
  `cost` y `margin` solo con `report.financial` y `null` si alguna línea no
  tenía costo.
- `GET /v1/reports/margin?from&to&branchId&groupBy` →
  `{totals, series: [{period, …}], byCategory: [{categoryId, name, …}]}` con
  `{net, cost, margin, rate, uncostedNet}` en cada uno.
- `GET /v1/reports/cash?from&to&branchId` →
  `{totals: {sessions, withDifference, surplus, shortage, net}, byRegister: [{branchId, cashRegisterName, sessions, withDifference, net}], byCashier: [{name, sessions, withDifference, surplus, shortage}], differences: [{id, branchId, cashRegisterName, closedAt, closedBy, difference, note}]}`
  por día de cierre.
- `GET /v1/reports/inventory?branchId` →
  `{totals, byBranch: [{branchId, …}], byCategory: [{categoryId, name, …}]}`
  con `{units, costValue, retailValue, uncostedUnits}`.
- `GET /v1/reports/payables` →
  `{totals: {current, days1to30, days31to60, over60, total}, bySupplier: [{supplierId, supplierName, …, total}]}`.
- Ventas: cada línea de `GET /v1/sales/{id}` trae `unitCost` (el guardado
  en la venta) con `product.view_cost` (BN28); los reportes lo usan para el
  margen.
- Stock (BN25): cada fila de `GET /v1/stock` trae `minStock` (de la sucursal
  activa, `null` sin mínimo propio) y `stockLevel` calculado con ese mínimo;
  filtros `needsRestock=true` (mínimo o debajo, o agotado) y
  `variantIds=a,b`. `PATCH /v1/stock/{variantId}/min {minStock}` con la
  sucursal activa responde la fila; `null` quita el mínimo.
- Conteos (BN26), con la sucursal activa: `GET /v1/inventory-counts` →
  `[{id, number, status: in_progress | applied | cancelled, branchId, categoryName, lines, counted, withDifference, createdBy, createdAt, appliedAt}]`;
  `GET /{id}` →
  `{…, categoryId, note, lines: [{id, variantId, productId, productName, variantLabel, sku, barcode, expected, counted, unitCost?}], updatedAt, appliedBy, cancelledAt}`;
  `POST {categoryId?, note?}` (idempotente), `PUT /{id}/lines {lines: [{lineId, counted | null}]}`,
  `POST /{id}/apply` (`stock.count_apply`) y `POST /{id}/cancel`.
- Movimientos: los de un ingreso con `supplierId` traen `supplierName`
  (BN29); los de un conteo, `sourceId` y `sourceNumber` del conteo.
- Códigos de error nuevos propuestos: `invalidMinStock`, `countInProgress`,
  `countNotFound`, `invalidCountTransition`, `nothingCounted`.

### 7.11 Contratos que usa N11 (propuestos sobre B11)

Tipos en `apps/web/src/panel/features/subscription/domain/subscription.ts`.
Modelo y reglas SUS-R1 a SUS-R9 en
[panel-plataforma.md](panel-plataforma.md) §4.4.

- `GET /v1/business/subscription/status` (cualquier miembro) →
  `{status, trialEndsAt, periodEnd, graceEndsAt, readOnly}`, para el aviso de
  arriba del panel: al dueño cuando a la prueba le quedan 7 días o menos, con
  el pago vencido o con la suscripción cancelada por terminar; a todos cuando
  el negocio está en solo lectura.
- `GET /v1/business/subscription` (solo el dueño, `is_owner`; los demás 403
  `permissionDenied`) (BN10) → lo anterior más
  `{plan: {name, description, price, intervalMonths}, paidThrough, cancelledAt, pendingInvoice, paymentReport, invoices, instructions: {bankName, accountNumber, accountHolder, whatsapp, qrImageUrl}}`;
  `invoices` sin los anulados, el más nuevo primero.
- `POST /v1/business/subscription/payment-reports` (BN30, multipart:
  `periods`, `method` `qr|bank_transfer`, `reference`, `note`, `proof` imagen
  JPG, PNG o WebP de hasta 5 MB): uno pendiente a la vez
  (`paymentReportPending`); pide la referencia o la foto
  (`referenceOrProofRequired`). El monto es el del cobro pendiente si cubre
  los mismos meses; si no, precio × meses. Errores `invalidPeriods`,
  `reportMethodRequired`, `referenceTooLong`, `noteTooLong`,
  `invalidProofType`, `proofTooLarge`. Responde la suscripción con
  `paymentReport`; el rechazo del equipo vuelve con `status: rejected` y
  `rejectedReason`.
- Con el negocio en solo lectura, las escrituras responden 403
  `subscriptionExpired` (SUS-R3); el panel ya tiene el texto.

## 8. Fuera de alcance (v1 del panel)

- Vender, cobrar pedidos, abrir o cerrar caja desde el panel.
- Varios negocios en una misma vista (consolidado entre negocios).
- Promociones y fiado (B11, cuando existan en la API).
- Facturación electrónica SIN.
- Funcionamiento sin internet.
- Editor visual de la tienda en línea (temas, colores).

## 9. Criterios de aceptación (generales)

- Dado un cajero sin `report.sales`, cuando entra al panel, entonces no ve
  Reportes en el menú y `/panel/<slug>/reportes` muestra "Sin permiso".
- Dado un encargado asignado solo a la sucursal A, cuando abre el selector de
  sucursal, entonces solo aparece A.
- Dado un usuario sin `product.view_cost`, cuando edita un producto, entonces el
  formulario no muestra costo ni margen.
- Cuando entra un pedido web, entonces aparece en el tablero en menos de 2 s sin
  recargar.
- Dadas dos pestañas abiertas, cuando vence el access token, entonces ambas
  siguen funcionando y la sesión no se revoca.
- Dado un negocio suspendido, cuando un miembro abre el panel, entonces ve
  "Negocio suspendido".
- Cuando alguien intenta registrar un negocio con el slug `panel`, entonces el
  backend lo rechaza.
- Dada una página de tienda, cuando se carga, entonces no descarga código del
  panel ni recibe la cookie de sesión (README §7).

## 10. Preguntas abiertas

- ¿Las devoluciones se hacen también desde el panel? Necesitan una sesión de
  caja para el reembolso en efectivo. Propuesta: v1 solo en el POS; en el panel,
  consulta y anulación.
- ¿Pagos a proveedores "desde caja" en el panel? Decidido en N9: se elige una
  caja abierta de las sucursales donde la persona tiene `cash.movement`; si no,
  el pago queda registrado fuera de caja (BN24).
- ¿Pueden entrar al panel los cajeros? Propuesta: sí, verán solo lo que permite
  su rol (pedidos, sus ventas, clientes).
- Entrar al panel escaneando un QR desde la app (patrón `auth_sso_codes` de
  LaCase): cómodo para dueños que solo usan el celular. Propuesta: después de
  la v1.
