# Roadmap del backend

Plan para construir `cumavi-shop-backend` (`apps/backend`) y conectar la app POS y el catálogo
web. Estado: **Planificado** · **En curso** · **Hecho**.

Última actualización: 2026-12-09 (B0–B9 hechos en backend, app y web,
incluido clientes en la app (F9) y compras (F25); el backend vive en
`apps/backend` del monorepo).

## Reglas

- Cada fase deja una API usable de punta a punta, con migración, seeders,
  tests de los invariantes de la fase y Swagger actualizado.
- La app conecta cada módulo apenas está listo (flavor `api`), sin esperar al
  resto; el flavor `mock` sigue funcionando para demos.
- Los contratos de [roadmap.md](roadmap.md) (F2–F6) se respetan; los cambios
  están listados en F23.
- Tamaños: S ≈ 2–3 días, M ≈ 1 semana, L ≈ 2 semanas (una persona).

## Resumen

| Fase | Contenido | Tamaño | App POS | Web | Features móviles | Estado |
|---|---|---|---|---|---|---|
| B0 | Limpieza y fundación | M | — | — | — | **Hecho** (2026-10-06) |
| B1 | Identidad, negocio, sucursales, equipo base | L | F17, F18, F19 | — | F1 | **Hecho** (backend 2026-10-06; app 2026-10-14) |
| B2 | Catálogo | L | F20, F23 | — | F2, F6, F7 | **Hecho** (backend 2026-10-14; app 2026-10-16) |
| B3 | Inventario | M/L | F20, F24 | — | F3 | **Hecho** (backend 2026-10-14; app 2026-10-16) |
| B4 | Caja y métodos de pago | M | F21, F22 | — | — | **Hecho** (backend 2026-10-14; app 2026-10-16) |
| B5 | Ventas | L | F20, F21, F23 | — | F4, F5 | **Hecho** (backend 2026-10-14; app 2026-10-16) |
| B6 | Clientes | S | F9 | — | F9 | **Hecho** (backend 2026-10-14; app 2026-12-08) |
| B7 | Ecommerce y pedidos | L | F11, F12, F26 | API, sin exportación estática | F11, F12, F13 | **Hecho** (backend y web 2026-10-14; app 2026-10-16) |
| B8 | Equipo y roles | M | F14 | — | F14 | **Hecho** (empleados 2026-10-14/16; roles, PIN y auditoría 2026-12-09) |
| B9 | Compras | L | F25 | — | — | **Hecho** (2026-12-09) |
| B10 | Reportes y alertas | M/L | F15, F16 | — | F15, F16 | Planificado |
| B11 | Posterior | — | F8, F10 | marketplace | F8, F10 | — |

Hito **MVP para piloto** = B0–B5 (un negocio vende con varias sucursales y
cajas). Hito **catálogo en línea** = + B6–B7. Hito **gestión completa** = +
B8–B10. Los hitos **MVP para piloto** y **catálogo en línea** están
completos en backend, app y web.

```mermaid
flowchart LR
  B0 --> B1 --> B2 --> B3 --> B5
  B1 --> B4 --> B5
  B5 --> B6 --> B7
  B1 --> B8
  B3 --> B9
  B5 --> B10
  B9 --> B10
```

---

## B0 · Limpieza y fundación — M

**Objetivo:** un proyecto limpio de Cumavi que compila, arranca y tiene la base
común.

- `git init` con remote nuevo; `package.json` → `cumavi-shop-backend`; docker
  `cumavi-api`, `cumavi-postgres`, `cumavi-redis`; `.env.template` corregido.
- Borrar `src/store`, `src/profile`, `dist/`, todas las migraciones y los
  seeders viejos. Sacar `google-services.json`.
- Copiar desde LaCase HEAD la base común ([reutilización](reutilizacion-lacase.md)).
- Prefijo `/v1`, CORS, Swagger, throttler, guard JWT global con `@Public`.
- Filtro de errores con `code` y mapeo de errores de Postgres.
- `TenantContext` + decoradores `@BusinessScoped`, `@BranchScoped`,
  `@RequirePermission`, `@Ctx` (guards vacíos hasta B1).
- `DocumentSequenceService`, helper `withIdempotency` + tabla
  `idempotency_keys`, helpers de dinero en centavos.
- `StorageProvider` + `LocalStorageProvider` + tabla `files`.
- Health check (`/v1/health`), logging pino.
- Migración inicial con las tablas de plataforma.
- Jest configurado con base de datos de prueba (docker).

**Listo cuando:** `npm run build` y `npm run test` pasan; `docker compose up`
levanta API, Postgres y Redis; `/v1/health` responde; Swagger en `/docs`.

**Tal como se construyó (2026-10-06, commit `02d0fc1`):**
- Proyecto rehecho desde cero en la misma carpeta (el respaldo del clon viejo
  se borró el 2026-12-08); `git init` local, sin remote. El 2026-12-08 pasó a
  `apps/backend` del monorepo con su historial (`git subtree`).
- Docker: Postgres 16 expone el puerto **5433** en el host (5432 suele estar
  ocupado por un Postgres local) y crea también `cumavi_shop_test`. La API en
  contenedor es opcional (`docker compose --profile api up`).
- Errores con `code` (`AppError`), mapeo de constraints nombradas de
  Postgres (`common/errors/constraint-codes.ts`), `validationFailed` con
  `details.fields`.
- Idempotencia: `IdempotencyService.run` dentro de la misma transacción;
  numeración con `DocumentSequenceService` (probado con 50 llamadas
  concurrentes).
- `StorageProvider` + disco local y `POST /v1/files?purpose=logo|banner|avatar`;
  las miniaturas quedan para B2.
- Bull y socket.io **no** se instalaron todavía: llegan con B7 (pedidos en
  tiempo real). Tampoco passport: el guard JWT usa `@nestjs/jwt` directo.
- En Jest no se cargan `@fastify/static` ni Swagger (dependen de paquetes
  solo ESM).

## B1 · Identidad, negocio, sucursales y equipo base — L

- Correo y contraseña propios (sin terceros): `POST /auth/register`,
  `/auth/login`, `/auth/refresh` (rotación + detección de reuso),
  `/auth/sign-out`, `PUT /me/password`; `/me`,
  `/me/memberships`; dispositivos.
- `POST /businesses` (registro transaccional), `GET/PATCH /business`,
  `business_settings`.
- Sucursales (CRUD, horarios, principal) y cajas.
- Catálogo de permisos y 4 plantillas de rol (seeders); membresía del dueño;
  `TenantGuard`, `BranchGuard` y `PermissionGuard` funcionando.
- Superadmin: listar, suspender y reactivar negocios; contraseña temporal
  para un usuario.
- Seeder demo: "Illimani Store" con 2 sucursales, cajas y usuarios de cada rol.

**Docs:** [auth y negocio](modulos/auth-y-negocio.md),
[sucursales](modulos/sucursales.md), [roles](modulos/roles.md),
[plataforma](modulos/plataforma.md).
**Listo cuando:** la app (F18) se registra con correo y contraseña, crea el negocio y
elige sucursal y caja; un usuario sin permiso recibe 403.

**Tal como se construyó (2026-10-06, commit `2d8fda6`):** backend completo y
probado (32 pruebas de integración); falta el lado app (F17–F19).
- **Cambio de auth (2026-10-06, commit `e0097db`):** se reemplazó el login
  con Firebase por correo + contraseña propios (scrypt), sin terceros. Bloqueo
  de 15 min tras 5 fallos; recuperación con contraseña temporal del
  superadmin (`POST /v1/admin/users/{id}/reset-password`) y, en B8, del
  dueño. Se eliminaron `/auth/firebase`, `/auth/dev` y `auth_identities`;
  Firebase queda solo para push (B7).
- `GET /v1/branches/current` (`x-branch-id`): la app lo llama al elegir
  sucursal para validar que esté activa y permitida.
- `permissions` usa la clave (`sale.cancel`) como PK y `role_permissions`
  guarda `permission_key`. El catálogo vive en
  `src/team/permission-catalog.ts` y se sincroniza al arrancar la API.
- El registro siempre crea el método **Efectivo** aunque no se elija (PAG-R2).
- Suspender un negocio invalida el cache de contexto antes de responder (no
  por evento asíncrono).
- Pendiente para fases siguientes: alta de empleados (hecha en B8 parcial),
  PIN y CRUD de roles (B8); validar sesiones de caja abiertas al desactivar
  sucursal o caja (hecho en B4) y pedidos pendientes (B7).
- App (F17–F19, 2026-10-14): cliente HTTP con refresh, login y registro con
  correo, cambio de contraseña obligatorio, selector de negocio y sucursal y
  acciones ocultas según permisos.
- Demo: `npm run seed:demo` crea Illimani Store con C1 Sopocachi y C2
  Miraflores y un usuario por rol (`duena@`, `encargado@`, `cajero@`,
  `almacen@illimani.test`, contraseña `Demo1234`).

## B2 · Catálogo — L

- Categorías (contrato F2).
- Productos con opciones, valores, variantes, variante por defecto, códigos
  (lookup, sugerencia de SKU), fotos (subida, orden, miniaturas).
- `PricingService`, precio por variante (F7) y por sucursal.
- Búsqueda paginada (nombre, categoría, valor de variante, código); bajo stock.
- Seeder demo desde `packages/mock-catalog/catalog.json`.

**Docs:** [categorías](modulos/categorias.md), [productos](modulos/productos.md).
**Listo cuando:** la app (F20) crea y edita productos contra la API, escanea
códigos y ve los precios de su sucursal.

**Tal como se construyó (2026-10-14, commit `ca75fd4`, junto con B3):**
- Todas las rutas de productos usan `x-branch-id`: el stock y el precio que
  devuelven son los de esa sucursal.
- Fotos: `POST /v1/products/images` sube una foto sin producto (para el
  formulario de alta) y devuelve `fileId`; `POST /v1/products` recibe
  `imageFileIds` en orden y cada variante apunta a una foto con
  `imageFileId`. Con `sharp` se guarda un WebP de hasta 1280 px y una
  miniatura de 320 px (`thumbUrl`).
- Stock inicial: `stock` en el producto simple o en cada variante, aplicado en
  la sucursal activa como movimiento `initial` (en lugar de una lista
  `initialStock` por sucursal).
- Respuesta del producto: categoría embebida (`category`), `basePrice`,
  `variantPrice` por variante, `stockLevel` (`healthy`/`low`/`outOfStock`
  con `business_settings.low_stock_threshold`), `stockByBranch` con
  `stock.view_all_branches`. Los productos simples devuelven `variants: []`.
- `GET /v1/products/low-stock` devuelve productos (como
  `getLowStockProducts` de la app), los más urgentes primero.
- Búsqueda: columna `search_text` con índice trigram (`pg_trgm`); busca en
  nombre, valores de variantes, categoría y, desde 3 caracteres, códigos.
- PUT acepta `defaultStockTo` (PRO-R6) para mover el stock de la variante
  por defecto al pasar a tener variantes.
- Demo: los 14 productos del mock con fotos, SKU sugeridos y stock en C1.

## B3 · Inventario — M/L

- `branch_stock`, `StockService`, `POST /stock-movements`, historial,
  `variant_removed`.
- Stock inicial al crear productos.
- Stock de otras sucursales.
- Transferencias (borrador, enviar, recibir, cancelar).

**Docs:** [inventario](modulos/inventario.md).
**Listo cuando:** pasan los tests de concurrencia de stock (nunca < 0); la app
registra ingresos y ajustes y hace transferencias (F24).

**Tal como se construyó (2026-10-14, commit `ca75fd4`):**
- `StockService.apply` es la única vía de escritura (prueba: 50 ajustes
  concurrentes sobre 10 unidades → exactamente 10 aplicados, nunca < 0).
- `POST /v1/stock-movements` recibe un lote con `id` de la app:
  `{id, kind: receipt | adjustment, supplierName?, note?, lines: [{productId,
  variantId?, quantity | delta | countedQuantity, reason?, unitCost?}]}`.
  Reenviar el mismo `id` devuelve los mismos movimientos. El conteo se
  calcula en el servidor con la fila bloqueada.
- Los tipos y motivos usan los nombres de la app: `saleReturn`,
  `transferOut`, `transferIn`, `variantRemoved`.
- Historial: `GET /v1/stock-movements` con `from`/`to`, `types` separados por
  coma y paginado por `cursor` (`nextCursor`).
- Transferencias: `displayNumber` (`TR-0001`), `shortage` por línea; enviar y
  cancelar solo desde el origen, recibir solo desde el destino (si no, 403
  `branchForbidden`); al recibir, las líneas no enviadas entran completas.
- Pendiente: stock mínimo por variante (B10).

## B4 · Caja y métodos de pago — M

- Métodos de pago (CRUD, orden, QR).
- Sesiones por caja: abrir, resumen, movimientos de entrada y salida con foto,
  cerrar con esperado, diferencia y snapshot; historial.

**Docs:** [métodos de pago](modulos/metodos-de-pago.md), [caja](modulos/caja.md).
**Listo cuando:** la app abre y cierra caja contra la API, registra entradas y
salidas, y el cierre ciego funciona (F22).

**Tal como se construyó (2026-10-14, commit `79927c9`, junto con B5):**
- Métodos de pago: el tipo `cash` no se crea (cada negocio tiene uno desde el
  registro); en la API los tipos usan los nombres de la app (`bankTransfer`).
  Sin borrado: se desactivan. El QR se sube con
  `POST /v1/payment-methods/{id}/qr`.
- Foto del comprobante con **subida previa**:
  `POST /v1/cash-movements/photos` devuelve `{id, url, thumbUrl}` y el
  movimiento (JSON) la referencia con `photoFileId`.
- Motivos de entradas y salidas en camelCase: entrada `changeFund` u `other`;
  salida `expense`, `withdrawal`, `supplierPayment` u `other`
  (`invalidCashMovementReason` si no corresponde al tipo).
- Las rutas de caja usan la sucursal activa (`x-branch-id`); una sesión de
  otra sucursal responde 403 `branchForbidden`.
- `GET /v1/branches/{id}/cash-registers` agrega `openSession` (selector de
  caja de F19). No se puede desactivar una caja ni una sucursal con sesión
  abierta (`cashSessionHasPendingWork`).
- `insufficientCash` también aplica a los reembolsos en efectivo.
- Push al cerrar con diferencia: hecho con B7 (notificación, socket y push).

## B5 · Ventas — L

- `POST /sales` con pago dividido, precios del servidor, prorrateo, `unit_cost`,
  numeración por sucursal; `quote`.
- Historial, detalle, comprobante.
- Anular y devolver (reglas de F5).
- Resumen diario para Inicio.

**Docs:** [ventas](modulos/ventas.md).
**Listo cuando:** pasan los tests de Σ pagos = total, prorrateo, anulación con
la sesión cerrada y devoluciones acumuladas; la app vende con pago dividido
(F21) y el cierre de caja cuadra.

**Tal como se construyó (2026-10-14, commit `79927c9`):**
- Líneas con `{productId, variantId?, quantity, expectedUnitPrice?}` (como
  inventario: sin `variantId` se usa la variante por defecto).
- Prorrateo del descuento en centavos por **mayor residuo** (Σ = descuento
  exacto). La app hoy redondea línea por línea: con F23 debe usar
  `discountAmount`/`lineTotal` y los montos de devolución que da el servidor.
- La venta devuelve los derivados que la app calculaba: `subtotal`, `total`,
  `change`, `itemCount`, `status`, `refundedTotal` y por línea
  `returnableQuantity`.
- `displayNumber` es `#0019` por sucursal (sin código de sucursal; el
  comprobante muestra la sucursal).
- Devolución: responde `{return, sale}`; en la sucursal de la venta, con una
  sesión abierta (`cashSessionId`) y ventana hasta el final del día local
  `soldAt + return_window_days`.
- Venta sin sesión solo con `allow_sale_without_session`: no suma a ninguna
  caja y se anula solo el mismo día local.
- Resumen: `GET /v1/sales/summary?date=` (día local del negocio) o `?since=`
  (para el cierre); sin `sale.view_all`, solo las ventas propias.
- `customerId` en la venta llega con B6.

**Hito MVP para piloto:** backend completo el 2026-10-14; app conectada el
2026-10-16 (F17–F24: catálogo, inventario, transferencias, métodos de pago,
varias cajas con cierre ciego, ventas con pago dividido, cotización y
`priceChanged`, comprobante con la sucursal, ajustes del negocio).

## B6 · Clientes — S

- CRUD, búsqueda, deduplicación por celular, totales, historial; cliente en la
  venta.

**Docs:** [clientes](modulos/clientes.md).

**Tal como se construyó (2026-10-14, commit `388eca4`):**
- `/v1/customers`: CRUD con búsqueda, celular único por negocio
  (`customerPhoneTaken`) y totales netos de compras.
- `upsertByPhone` crea o reutiliza el cliente de cada pedido web (B7).
- `customerId` opcional en `POST /v1/sales`.
- 2026-12-08: la venta (`SaleDto`, también en el comprobante) trae
  `customer` `{id, name, phone, docType, docNumber, invoiceName}`, aunque el
  cliente esté borrado (CLI-R3), y `GET /v1/customers/{id}/sales` da sus
  compras en todas las sucursales (`customer.view` + `sale.view_all`,
  cursor). `GET /v1/customers/{id}/orders` queda pendiente: los pedidos
  cobrados ya aparecen como ventas.
- **App (F9, 2026-12-08):** Más → Clientes (lista con búsqueda, ficha con
  totales, WhatsApp, llamar e historial, alta, edición y borrado); cliente
  opcional en el cobro de mostrador (buscar o crear); el comprobante
  (pantalla, PDF, ticket y texto) muestra nombre o razón social y CI/NIT, y
  WhatsApp va al celular del cliente.

## B7 · Ecommerce y pedidos — L

- Configuración de la tienda en línea; flags de sucursal; `show_online`.
- API pública (tienda, productos, pedido, estado).
- Bandeja de pedidos, estados, edición, cobro (crea la venta).
- Websocket y push de pedidos nuevos.
- **Web:** repositorios HTTP, quitar `output: 'export'`, selector de sucursal,
  manejo de `priceChanged` e `insufficientStock`, página de estado del pedido.

**Docs:** [ecommerce](modulos/ecommerce.md),
[archivos y notificaciones](modulos/archivos-y-notificaciones.md).
**Listo cuando:** un pedido hecho en la web aparece en la bandeja del POS en
menos de 2 s y se cobra como venta.

**Tal como se construyó (backend 2026-10-14, commits `3ec6445` y `8ee8bc8`):**
- Tienda: `/v1/online-store` (configuración) y API pública `/v1/public/*`
  (directorio, tienda con sucursales, horarios y métodos con `showOnline`,
  productos sin costo, pedido y estado por `publicToken`), con límites por IP
  y por celular. Listado de productos con filtro `showOnline`.
- Pedidos: número desde 1001, precios y stock del servidor sin reservar,
  cliente por celular; bandeja por sucursal con estados, edición, envío y
  `POST /v1/orders/{id}/checkout`, que crea la venta (`channel: onlineOrder`,
  `delivery_fee`) con `SalesService.create`.
- Tiempo real: Socket.IO en `/realtime` con salas `user:`, `business:` y
  `branch:`; notificaciones (bandeja + socket + push FCM) de pedido nuevo,
  cierre de caja con diferencia y transferencia por recibir. Avisos solo
  después del commit.
- Demo: tienda habilitada y 3 pedidos en C1.
- **Web (2026-10-14):** con `NEXT_PUBLIC_API_URL` lee la API pública con ISR,
  elige sucursal de retiro, maneja `priceChanged` e `insufficientStock` y
  muestra el estado por token; sin la variable sigue el mock estático.
- **App (2026-10-16):** tienda en línea con retiro, envío y horarios por
  sucursal; bandeja de pedidos con socket y cobro; bandeja de notificaciones
  y push FCM (con `--dart-define`). F13 (importar por enlace) queda solo en el
  modo demo.

## B8 · Equipo y roles — M

- Alta de empleados por el dueño (correo + contraseña temporal; si el correo
  ya existe, solo se agrega la membresía), editar rol y sucursales,
  suspender, quitar, resetear su contraseña.
- CRUD de roles.
- PIN de cambio rápido.
- Auditoría de acciones sensibles.

**Docs:** [usuarios](modulos/usuarios.md), [roles](modulos/roles.md).

**Hecho hasta ahora (backend 2026-10-14, commit `388eca4`; app 2026-10-16):**
- `/v1/members`: el dueño crea la cuenta con contraseña temporal (o agrega la
  membresía si el correo ya existe), cambia rol y sucursales, suspende,
  quita y resetea la contraseña (solo si el empleado no trabaja en otro
  negocio). El dueño no se toca; el cache de permisos se invalida al
  instante.
- App: Más → Equipo con esas acciones.

**CRUD de roles (2026-12-09):**
- `POST /roles` (id del cliente, idempotente), `PATCH /roles/{id}`
  (reemplaza los permisos y audita `added`/`removed`), `DELETE /roles/{id}`
  (no las plantillas; `roleInUse` con miembros activos o suspendidos; las
  membresías quitadas pasan al rol Cajero). Todo con `role.manage`; el cache
  de permisos de todo el negocio se invalida.
- App: pestaña Roles en Equipo con alta, edición y borrado.

**PIN de cambio rápido (2026-12-09):**
- Migración `TeamPin`: `pin_failed_attempts`, `pin_locked_until`,
  `pin_updated_at`; `pin_hash` pasa a `varchar(255)` (el hash scrypt mide
  136).
- `PinService` (`members/`): definir con la contraseña actual, borrar
  (`member.update`), lista de candidatos de la sucursal y cambio con bloqueo
  atómico (5 fallos → 15 min). El cambio revoca la sesión de quien tenía el
  celular y desactiva su dispositivo. Detalle en
  [usuarios](modulos/usuarios.md) USR-R6.
- Suspender o quitar a un miembro cierra sus sockets después del commit
  (USR-R5).
- App: `features/quick_switch` (hoja de cambio, `/lock`, Mi PIN, bloqueo
  automático), "Borrar PIN" en el detalle del miembro.

**Auditoría (2026-12-09):**
- Permiso `audit.view` (negocio, sensible), solo para el Administrador; la
  migración `AuditView` lo da a los Administradores que ya existían.
- `GET /v1/audit-logs?action&userId&from&to&cursor&limit`: más nuevo
  primero, paginación por cursor, con el nombre de quien lo hizo y sin la
  IP. `action` acepta varias separadas por coma y `recurso.*`.
- Acciones nuevas: `customer.deleted`, `branch.deactivated`,
  `branch.default_changed`, `auth.refresh_reused` (sin negocio: no sale en
  la lista del negocio).
- App: Más → Actividad (`features/activity`), agrupada por día, con filtros
  Ventas, Caja, Inventario, Equipo y Acceso.

## B9 · Compras — L

- Proveedores; órdenes de compra; recepciones parciales; pagos (incluido
  "desde caja"); actualización de costo; cuentas por pagar.

**Docs:** [compras](modulos/compras.md).

**Proveedores (2026-12-09):**

- Módulo `purchases/` con `suppliers/` (entidad, servicio, controlador).
  Migración `Suppliers`: tabla `suppliers` (único
  `UQ_suppliers_business_name` sobre `name_normalized`) y
  `stock_batches.supplier_id`.
- `GET/POST /v1/suppliers`, `GET/PATCH /v1/suppliers/:id`. Leer pide
  `purchase.view` o `stock.receive` (selector del ingreso); escribir,
  `supplier.manage`. No hay `DELETE`: `isActive: false` lo desactiva.
- El ingreso rápido acepta `supplierId` (activo) y guarda su nombre.
- `CostService` (en `StockModule`) reemplaza el cálculo privado del ingreso:
  bloquea las variantes antes de promediar y aplica en orden varias líneas de
  la misma variante. Lo usarán las recepciones de compras.
- Errores `supplierNotFound`, `supplierNameTaken`, `supplierInactive`.
  Auditoría `supplier.created`, `supplier.updated`, `supplier.deactivated`.
- App: Más → Compras abre "Proveedores" (lista con buscador, inactivos al
  final, formulario con interruptor "Activo"); el ingreso de mercadería elige
  el proveedor de la lista (`SupplierPickerSheet`).

**Órdenes de compra y recepciones (2026-12-09):**

- `purchases/purchase-orders/`: entidades `purchase_orders`,
  `purchase_order_lines`, `purchase_receipts`, `purchase_receipt_lines`
  (migración `PurchaseOrders`). Totales y prorrateo puros en
  `purchase-rules.ts` (`purchaseTotals`, `receivedValueCents`,
  `amountDueCents`), con pruebas unitarias.
- Rutas de negocio: `GET /v1/purchase-orders` (cursor, filtros por estado en
  CSV, estado de pago, proveedor, sucursal, fechas), `GET /:id`, `POST`
  (borrador idempotente, `OC-0001` con `DocumentSequenceService`), `PUT /:id`
  (solo borrador), `POST /:id/confirm`, `POST /:id/receipts` (además
  `@BranchScoped`, sucursal destino activa) y `POST /:id/cancel`.
- Recepción: OC `FOR UPDATE`, `UPDATE` condicionado de `quantity_received`
  (`receiveQuantityExceeded`), `CostService` y luego `StockService.apply`
  (`purchase`, `source = purchase_receipt`). Evento `purchase.received` →
  notificación a `purchase.view` de la sucursal destino.
- Cancelar: sin recepciones → `cancelled`; parcialmente recibida → `received`
  con `closed_with_pending`. Monto adeudado = total, lo recibido o 0.
- Errores `purchaseOrderNotFound`, `invalidPurchaseTransition`,
  `receiveQuantityExceeded`, `paymentExceedsDue`. Auditoría
  `purchase.confirmed`, `purchase.received`, `purchase.cancelled`,
  `purchase.closed`.
- App: Compras con pestañas Órdenes / Proveedores, formulario con totales en
  vivo, detalle con acciones por estado y permiso, recepción por línea y
  envío de la OC al proveedor por WhatsApp (texto). La notificación abre el
  detalle (`PurchaseTarget`). Mock con tres OCs de ejemplo.

**Pagos y cuentas por pagar (2026-12-09):**

- Entidad `purchase_payments` (migración `PurchasePayments`): método con su
  nombre e `is_cash` como foto, monto > 0, referencia, nota, usuario y
  `cash_movement_id`.
- `POST /v1/purchase-orders/:id/payments` (`purchase.pay`, idempotente por el
  `id` del pago): OC `FOR UPDATE`, método activo, referencia si el método la
  pide, Σ pagos ≤ monto adeudado (`paymentExceedsDue` con `{balance}`);
  recalcula `paid_amount` y `payment_status`. Auditoría `purchase.paid`.
- Desde caja (`fromCashSessionId`): método de efectivo, `cash.movement`,
  sesión abierta de una sucursal accesible; `CashMovementsService
  .recordAutomaticOut` (exportado por `CashModule`) bloquea la sesión, exige
  efectivo y crea la salida `supplier_payment` con `source_type =
  'purchase_payment'`.
- `GET /v1/payables?supplierId&dueBefore` (`purchase.view`): total, vencido
  (zona horaria del negocio), saldo por proveedor y OCs con saldo por fecha
  de pago. `GET /purchase-orders/:id` trae los pagos.
- App: estado de pago, pagos y "Registrar pago" en el detalle (hoja con
  método, monto, referencia y "Pagar desde caja"); pestaña "Por pagar";
  grupo "Compras" en Actividad. El mock descuenta de la caja de demo.

## B10 · Reportes y alertas — M/L

- Reportes de ventas, margen, cierres, inventario, cuentas por pagar; CSV y
  Excel.
- Stock mínimo, alertas y lista de reposición.
- Conteos de inventario con documento.

**Docs:** [reportes](modulos/reportes.md).

## B11 · Posterior

- Planes y suscripción del SaaS: prueba gratis de 90 días y Bs 100 al mes
  (D28), cobros manuales y modo solo lectura (SUS-R1 a SUS-R9). Contratos
  propuestos por los paneles: BP8 ([plataforma](paneles/panel-plataforma.md)
  §7.4), BN10 y BN30 ([negocio](paneles/panel-negocio.md) §7.11).
- Promociones (F8; base: motor de promociones de LaCase).
- Fiado (F10).
- Sincronización offline (`POST /v1/sync/batch` usando la idempotencia).
- Almacenamiento R2/S3 y CDN.
- Facturación electrónica SIN.
- Marketplace social: búsqueda entre negocios, seguir, chat, compartir
  productos, carrito del consumidor.

---

## Cambios que la app POS necesita (resumen)

Detalle en [roadmap.md](roadmap.md), fase 5.

| Feature | Qué cambia | Fase backend | Estado |
|---|---|---|---|
| F17 | Cliente HTTP (dio), tokens, headers `x-business-id`/`x-branch-id`, `code` → `FailureCode`, UUID + `Idempotency-Key`, flavors mock/api | B0–B1 | **Hecho** (2026-10-14/16) |
| F18 | Login y registro con correo y contraseña contra la API (sin SMS ni Google) | B1 | **Hecho** (2026-10-14/16) |
| F19 | Selector de negocio, sucursal y caja | B1, B4 | **Hecho** (2026-10-14/16) |
| F20 | Repositorios mock → API, módulo por módulo | B2–B5 | **Hecho** (2026-10-14/16) |
| F21 | Métodos de pago como entidad; pago dividido | B4–B5 | **Hecho** (2026-10-14/16) |
| F22 | Varias cajas; entradas y salidas; cierre ciego | B4 | **Hecho** (2026-10-14/16) |
| F23 | Ajustes de contrato: `saleLineId`, `cashSessionId`, `unitCost`, uuid de variante, variante por defecto | B2–B5 | **Hecho** (2026-10-14/16) |
| F24 | Stock por sucursal y transferencias | B3 | **Hecho** (2026-10-14/16) |
| F25 | Compras | B9 | **Hecho** (2026-12-09) |
| F26 | Push, socket y bandeja de pedidos | B7 | **Hecho** (2026-10-14/16) |

## Cambios que la web necesita (B7) — hechos el 2026-10-14

- `catalogRepository()` y `orderRepository()` → HTTP.
- Quitar la exportación estática; ISR o SSR. (Se adelanta a P0 de los
  [paneles](paneles/README.md): el panel del negocio vive en la misma web.)
- Horario y dirección por sucursal; selector de sucursal de retiro.
- Métodos de pago con datos o QR.
- Variantes con precio e id uuid.
- Manejo de `priceChanged` e `insufficientStock`.
- Confirmación con `publicToken` y estado en vivo.
