# CLAUDE.md — cumavi-shop-backend (`apps/backend`)

API de Cumavi Shop (POS + catálogo en línea, multi-negocio y multi-sucursal).
NestJS 11 sobre Fastify, TypeORM 0.3 + PostgreSQL 16, Redis. Base técnica
reciclada de `lacase-backend` (no se modifica ese proyecto).

**Fuente de verdad del alcance:** `../../docs` (en la raíz del monorepo) —
`arquitectura-backend.md` (convenciones, auth, tenancy, errores),
`modelo-de-datos.md` (tablas), `modulos/*.md` (reglas numeradas, endpoints,
criterios de aceptación), `backend-roadmap.md` (fases). Antes de implementar
un módulo, leer su doc; si algo cambia al construirlo, actualizar el doc.

## Comandos

```bash
docker compose up -d cumavi-postgres cumavi-redis   # Postgres en el puerto 5433
npm run start:dev
npm run lint && npm run typecheck
npm test                 # unit
npm run test:int         # integración (base cumavi_shop_test, se recrea)
npm run migration:generate -- src/database/migrations/<Nombre>
npm run migration:run
npm run seed
```

## Estructura

```
src/
  main.ts, app.setup.ts (config común a main y tests), app.module.ts
  config/      envs.config.ts (joi; importar `envs`, nunca process.env)
  common/      errors/, http-exception/, response/, tenancy/, sequences/,
               idempotency/, audit/, money/, text/, dtos/, database/
  database/    datasource.config.ts, migrations/, seeders/
  <dominio>/   <dominio>.module.ts + entities/ + <feature>/{controllers,services,dtos}
```

## Reglas

**Respuestas y errores**
- Envelope global `{ok, statusCode, message, data}` (`ResponseInterceptor`);
  los servicios devuelven valores planos.
- Errores: lanzar `AppError` o sus atajos (`notFound('productNotFound')`,
  `conflict(...)`, `unprocessable(...)`) de `common/errors/app-error.ts`. El
  `code` debe existir en `common/errors/error-codes.ts` y usar el nombre del
  `FailureCode` de la app cuando ya exista.
- Violaciones de unicidad: nombrar la constraint en la entidad
  (`@Unique('UQ_tabla_campos', …)` / `@Index('UQ_…', …, { unique: true })`) y
  mapearla en `common/errors/constraint-codes.ts`.
- `ValidationPipe` global con `whitelist` + `forbidNonWhitelisted`: una
  propiedad no declarada en el DTO → 422 `validationFailed`.

**API**
- Prefijo `/v1`. Responder **DTOs en camelCase** con mappers; nunca
  entidades. El costo y el margen solo salen con `product.view_cost`, nunca en
  rutas públicas.
- Rutas de negocio: `@BusinessScoped()` (header `x-business-id`); de
  sucursal: `@BranchScoped()` (`x-branch-id`); permisos:
  `@RequirePermission('recurso.accion')`. Públicas: `@Public()`. Los guards
  son globales (orden en `AppModule`), no usar `@UseGuards` para tenancy.
- Servicios reciben el `TenantContext` (`@Ctx()`) y **toda consulta filtra
  `business_id`** (y `branch_id` cuando corresponde). Ids de otras entidades
  que llegan en el body se validan como del negocio.
- Escrituras que la app puede reintentar: aceptar `id` (UUID del cliente) y
  envolver con `IdempotencyService.run` (header `Idempotency-Key`).
- Números de documento con `DocumentSequenceService.next` dentro de la
  transacción (nunca `MAX()+1`).

**Auth (sin terceros)**
- Login con correo + contraseña propios; no usar Firebase Auth ni otro
  proveedor de identidad. Firebase queda solo para push (FCM, B7).
- Contraseñas con `PasswordService` (scrypt de `node:crypto`), política en
  `assertPolicy`. `users.password_hash` es `select: false`.
- Recuperación sin correos: contraseña temporal (`AuthService.resetPassword`)
  que obliga a cambiarla (`mustChangePassword`). Cambiar o resetear la
  contraseña revoca todos los refresh y los access tokens anteriores.

**Catálogo e inventario**
- **Solo `StockService.apply` escribe stock** (`branch_stock` +
  `stock_movements` en la misma transacción, líneas ordenadas por variante).
  Ventas, devoluciones, compras y transferencias lo llaman; nunca un
  `UPDATE branch_stock` directo.
- Todo producto tiene ≥ 1 variante; los simples usan la variante `is_default`
  (`key = 'default'`), que la API oculta. Un request sin `variantId` usa la por
  defecto (`ProductsService.resolveVariant`).
- Precio vigente con `PricingService.resolveMany(branchId, variantIds)`; nunca
  leer `base_price` directo para vender.
- El costo (`costPrice`) solo sale con `product.view_cost`.
- Enums de la API con los nombres de la app (`saleReturn`, `transferOut`…);
  en la base, snake_case. Mapear en los mappers (`inventory/stock.mappers.ts`).
- Dentro de una transacción no lanzar consultas en paralelo
  (`Promise.all`): comparten la conexión.

**Caja y ventas**
- Totales, prorrateo del descuento (mayor residuo), pagos y reembolsos se
  calculan solo en `sales/sale-rules.ts` (en centavos); cotización y venta
  usan la misma fórmula.
- El efectivo esperado se calcula solo en `CashSummaryService` (SQL en vivo,
  sin contadores): las ventas anuladas dejan de sumar solas.
- Locks: venta → sesión `FOR SHARE` (`CashSessionsService.lockOpen`); cierre,
  salida de efectivo y reembolso en efectivo → sesión `FOR UPDATE`; anular y
  devolver → venta `FOR UPDATE`. Una sesión abierta por caja la garantiza el
  índice `UQ_cash_sessions_register_open`.
- Ventas y devoluciones se numeran por sucursal (`DocumentSequenceService`,
  scope = `branch_id`); las ventas guardan snapshots (nombre, precio, costo,
  método de pago).

**Tienda en línea, pedidos y tiempo real**
- Las rutas públicas (`/v1/public/*`) son `@Public()` con `@Throttle`; nunca
  devuelven costo ni datos internos (`PublicCatalogService` arma los DTO
  campo por campo).
- Un pedido web no reserva stock; se cobra con `OrdersService.checkout`, que
  llama a `SalesService.create` con `SaleOrigin` (precios del pedido y
  envío). No duplicar la lógica de venta.
- Avisos (socket, notificación, push) solo después del commit:
  `afterCommit()` de `common/events/after-commit.ts`. Eventos de dominio en
  `common/events/domain-events.ts`; quién recibe qué en
  `notifications/notification.listeners.ts`.
- Socket.IO en `/realtime`: `auth: {token}` y luego `subscribe
  {businessId, branchId}`; salas `user:`, `business:`, `branch:`.
- Cambios de membresía: invalidar el cache de contexto
  (`TenantContextService.invalidate`) dentro de la operación.

**Base de datos**
- `timestamptz` siempre (`TimestampedEntity`); dinero `numeric(12,2)` y
  cálculos en centavos con `common/money`; cantidades `integer`.
- Columnas y propiedades de entidad en snake_case; FK explícita
  (`xxx_id` + `@ManyToOne` + `@JoinColumn({ name: 'xxx_id' })`).
- Migraciones generadas desde las entidades y revisadas; nunca
  `synchronize`. Un índice en una migración debe existir también en la
  entidad, o el próximo generate lo borra.
- Entidades, seeders, `config/` y `database/` usan **imports relativos**
  (ts-node del CLI no resuelve `src/...`).

**Transacciones (de LaCase)**
- `@Transactional()` de `typeorm-transactional`; los repositorios inyectados
  participan solos. No usar `QueryRunner` manual.
- Scripts que levantan el contexto de Nest deben llamar a
  `initializeTransactionalContext` antes de crear la app.

**DI (de LaCase)**
- Para usar el repositorio de una entidad de otro módulo, agregarla al
  `TypeOrmModule.forFeature` del propio módulo.

**Tests**
- Unit: helpers puros (`*.spec.ts` junto al archivo).
- Integración: `test/integration/*.int-spec.ts` con `createTestApp()`
  (`test/setup/test-app.ts`) y `app.inject(...)`. Cada módulo agrega tests de
  sus invariantes (stock ≥ 0, Σ pagos = total, permisos, etc.).
- En Jest no se cargan `@fastify/static` ni Swagger (dependen de paquetes
  ESM); `configureApp` los omite cuando `NODE_ENV=test`.
