# Panel de plataforma — superadmin (`apps/superadmin`)

## 0. Ficha

| | |
|---|---|
| App | `apps/superadmin` (Next.js), ver [arquitectura de los paneles](README.md) |
| Usuarios | Equipo de Cumavi con fila en `super_admins` |
| API | Solo `/v1/admin/*` (PLA-R1); ver [plataforma](../modulos/plataforma.md) |
| Depende de | B1 (superadmin básico, **hecho**); B11 (planes y suscripciones) |
| Estado | P0 y A1–A4 hechos con datos simulados (A4: 2026-10-28) |

## 1. Objetivo

Que el equipo de Cumavi administre la plataforma: ver quién se registra,
acompañar y dar de alta negocios, suspenderlos o reactivarlos, cobrar las
suscripciones y entender cómo crece el uso. **No es el panel de un negocio**:
desde aquí no se venden productos ni se ven las ventas de un negocio una por
una.

## 2. Acceso y seguridad

- Se entra con la misma cuenta global de Cumavi (correo y contraseña → `POST /v1/auth/login`).
  Después, `GET /v1/admin/me` (pedido BP1, §7) devuelve el rol y los permisos de
  plataforma; si el usuario no es superadmin ve "Sin acceso" y se cierra la
  sesión. Hasta que exista BP1, el panel prueba `GET /v1/admin/businesses`: si
  responde, la cuenta es superadmin y recibe el único rol del backend ("Super
  Administrador", los cinco permisos marcados ✔ en §5); un 403 la rechaza.
- El seeder crea el primer superadmin (`SUPERADMIN_EMAIL`,
  `SUPERADMIN_PASSWORD`) con una contraseña temporal: al entrar, el panel pide
  cambiarla (`PUT /v1/me/password`) antes de seguir.
- **ADM-R1** El panel solo llama a `/v1/admin/*`. Los datos de un negocio que
  muestra son los que exponen esos endpoints (perfil, métricas agregadas,
  estado), nunca sus ventas, clientes o costos en detalle (PLA-R1).
- **ADM-R2** Toda acción que cambia algo pide confirmación; suspender, desactivar
  una cuenta y anular un cobro piden además un motivo, que queda en la
  auditoría (PLA-R3).
- **ADM-R3** Dominio propio (`admin.<dominio>`), separado de la web de las
  tiendas y del panel del negocio, con `noindex`. Recomendado: protegerlo además con Cloudflare Access o una
  lista de IPs.
- **ADM-R4** Los permisos de plataforma ocultan menús y botones igual que en el
  panel del negocio; el servidor los valida igual.

## 3. Mapa de navegación

```
/ingresar
/                    Inicio (métricas de la plataforma)
/negocios            Lista y detalle de negocios
/negocios/nuevo      Registro asistido (A3)
/suscripciones       Suscripciones, cobros y planes (B11)
/usuarios            Cuentas de la plataforma
/equipo              Superadmins, roles y permisos de plataforma
/auditoria           Registro de acciones de superadmin
/configuracion       Catálogos de la plataforma (posterior)
```

## 4. Secciones

### 4.1 Inicio

| Bloque | Qué muestra | Fase |
|---|---|---|
| Negocios | Totales por estado (activo, suspendido, cerrado), nuevos por semana (gráfico) | A1 |
| Actividad | Negocios que vendieron en los últimos 7 y 30 días; últimos accesos | A2 |
| Distribución | Por tipo de negocio y por departamento | A2 |
| Uso | Ventas y pedidos en línea de toda la plataforma (cantidad y monto agregado), tiendas en línea habilitadas | A2 |
| Suscripciones | Ingreso mensual recurrente, pruebas por vencer, cobros vencidos, altas y bajas del mes | A4 (B11) |

### 4.2 Negocios

| Pantalla | Qué hace | Permiso | API | Fase |
|---|---|---|---|---|
| Lista | Nombre, slug, tipo, departamento, dueño, estado, plan, fecha de registro, último acceso, ventas 30 días. Búsqueda (nombre, slug, NIT, celular del dueño), filtros (estado, tipo, departamento, plan, actividad), exportar CSV | `platform.businesses.view` | `GET /v1/admin/businesses?q&status` | A1 (filtros extra en A2) |
| Detalle | Perfil (logo, NIT, ciudad), dueño con botón de WhatsApp, sucursales, cantidad de miembros, productos, ventas y pedidos de 30 días, link a la tienda en línea, plan y suscripción, historial de auditoría, notas internas | `platform.businesses.view` | `GET /v1/admin/businesses/{id}` | A1 (plan y notas después) |
| Suspender / reactivar | Con motivo; avisa que corta el acceso de todos los miembros y oculta la tienda (PLA-R2) | `platform.businesses.manage` | `POST …/suspend`, `…/reactivate` | A1 |
| Notas internas | Seguimiento comercial y de soporte ("llamar el lunes", "pidió capacitación") | `platform.businesses.manage` | Nuevo (§7) | A3 |
| Plan | Cambiar plan, extender prueba, ver cobros del negocio | `platform.subscriptions.manage` | B11 | A4 |

### 4.3 Registro asistido

Para cuando el equipo da de alta a un negocio (en una visita o por WhatsApp)
en lugar de que el dueño se registre solo desde la app.

| Pantalla | Qué hace | Permiso | Fase |
|---|---|---|---|
| Nuevo negocio | Los mismos datos del registro de la app (pasos 3 y 4: nombre, tipo, departamento, ciudad, NIT, categorías, métodos de pago) más el celular del dueño | `platform.businesses.create` (nuevo) | A3 |
| Invitación al dueño | Crea la invitación de dueño para ese celular y un link para enviarlo por WhatsApp; al entrar con ese celular, la persona queda como dueña | idem | A3 |
| Solicitudes (opcional) | Si se decide revisar los registros antes de activarlos: lista de negocios en revisión, aprobar o rechazar | idem | Pregunta abierta (§9) |

Necesita backend: crear un negocio sin dueño todavía, con una invitación de
dueño pendiente (hoy `POST /v1/businesses` crea al usuario que llama como
dueño, NEG-R3).

### 4.4 Suscripciones (B11)

| Pantalla | Qué hace | Permiso |
|---|---|---|
| Planes | Crear y editar planes: nombre, precio en Bs, cada cuánto se cobra, días de prueba, por defecto, se ofrece o no; datos de pago de Cumavi (banco, cuenta, titular, WhatsApp, QR) | `platform.plans.manage` |
| Suscripciones | Una por negocio: plan, estado, periodo actual, próximo cobro; filtros por estado | `platform.subscriptions.view` |
| Cobros | Generar el cobro del periodo, marcarlo pagado con método, referencia y foto del comprobante (QR o transferencia), anular con motivo; recordatorio por WhatsApp | `platform.subscriptions.manage` |
| Acciones | Cambiar de plan, extender la prueba, dar meses de cortesía, cancelar | `platform.subscriptions.manage` |

Estados propuestos de la suscripción:

```mermaid
stateDiagram-v2
  [*] --> trialing : registro
  trialing --> active : primer pago
  trialing --> expired : vence la prueba sin pago
  active --> past_due : cobro vencido
  past_due --> active : pago
  past_due --> expired : vence la gracia
  active --> cancelled : cancela
  expired --> active : pago
```

Modelo decidido el 2026-10-27 (D28): **prueba gratis de unos tres meses (90
días) y después Bs 100 al mes**. Hoy hay un solo plan, "Mensual", sin límites
de sucursales, miembros ni productos; el equipo puede crear otros planes
(precio, cada cuánto se cobra, días de prueba) si el modelo cambia.

Reglas:

- **SUS-R1** Todo negocio tiene una suscripción; el registro (desde la app o
  asistido) la crea en prueba con el plan por defecto, desde la fecha de
  registro.
- **SUS-R2** El cobro es manual en v1 (QR, transferencia o efectivo,
  registrado por el equipo). El dueño puede informar su pago desde el panel
  (BN30) y el equipo lo confirma o lo rechaza con motivo. La pasarela de pago
  es posterior.
- **SUS-R3** El cobro vence cuando termina la prueba o el tiempo pagado. Hay 7
  días de gracia (`past_due`) y después el negocio queda en **solo lectura**
  (`expired`): ve sus datos pero no vende ni cambia nada (403
  `subscriptionExpired`); no se borra nada (como PLA-R2). Propuesta de los
  paneles; se confirma con el backend.
- **SUS-R4** Este modelo no tiene límites por plan. Si un plan futuro los
  tiene, los valida el servidor (`planLimitReached`) y los paneles solo
  muestran el aviso.
- **SUS-R5** Un cambio de plan o de precio no cambia los cobros ya emitidos.
- **SUS-R6** El servidor emite el cobro del siguiente periodo 7 días antes de
  que termine la prueba o el tiempo pagado. Si se anula un cobro pendiente, se
  emite otro con el precio vigente.
- **SUS-R7** Un pago continúa donde termina el tiempo pagado (pagar durante la
  gracia no regala días); si el negocio ya estaba en solo lectura, el periodo
  empieza el día del pago. Se pagan 1, 2, 3, 6 o 12 periodos juntos; un pago
  hecho durante la prueba empieza cuando la prueba termina.
- **SUS-R8** La prueba se extiende (7, 15 o 30 días) solo si el negocio nunca
  pagó; los meses de cortesía (1 a 3) quedan como un cobro pagado de Bs 0 con
  el motivo. Extender, dar cortesía, anular un cobro, cancelar y rechazar un
  pago informado piden motivo (ADM-R2) y quedan en la auditoría.
- **SUS-R9** Cancelar no emite más cobros y anula el pendiente; el negocio
  funciona hasta el fin del tiempo pagado. Reanudar vuelve a calcular el
  estado con las fechas.

Tablas propuestas: `plans` (código, nombre, precios, `limits jsonb`,
`features jsonb`, `trial_days`, `is_public`), `subscriptions` (`business_id`,
`plan_id`, `status`, `trial_ends_at`, `current_period_start/end`,
`cancel_at`), `subscription_invoices` (número, periodo, monto, estado
pending/paid/void, `due_date`, `paid_at`, método, referencia,
`proof_file_id`), `business_notes`. Ya están reservadas en
[modelo de datos](../modelo-de-datos.md) §12.

### 4.5 Usuarios

| Pantalla | Qué hace | Permiso | API | Fase |
|---|---|---|---|---|
| Lista | Búsqueda por nombre, celular o email; estado, último acceso, cantidad de negocios | `platform.users.view` | `GET /v1/admin/users?q` | A1 |
| Detalle | Métodos de entrada (SMS, Google), membresías (negocio y rol), dispositivos, último acceso | `platform.users.view` | Ampliar `/v1/admin/users/{id}` | A2 |
| Desactivar / reactivar | Con motivo (AUT-R4) | `platform.users.manage` | `PATCH /v1/admin/users/{id}` | A1 |
| Cerrar sesiones | Revoca todas sus sesiones (familias de refresh) | `platform.users.manage` | Nuevo (§7) | A2 |

### 4.6 Equipo de Cumavi

Superadmins, roles de plataforma y sus permisos (`super_admin_roles`,
`super_admin_permissions`). Agregar a una persona por celular o email de una
cuenta existente. Permiso `platform.superadmins.manage`. Fase A2.

### 4.7 Auditoría

Todas las acciones de superadmin (PLA-R3): quién, qué, sobre qué negocio o
usuario, motivo, fecha, IP; filtros por persona, acción, negocio y fechas.
Permiso nuevo `platform.audit.view`. Fase A2.

### 4.8 Configuración de la plataforma (posterior)

Tipos de negocio y sus categorías sugeridas (NEG-R4), métodos de pago
sugeridos, plantillas de rol, textos legales. Hoy viven en código; pasan a la
base de datos solo si cambian seguido.

## 5. Permisos de plataforma

| Permiso | Existe | Uso |
|---|---|---|
| `platform.businesses.view` | ✔ | Lista y detalle de negocios |
| `platform.businesses.manage` | ✔ | Suspender, reactivar, notas |
| `platform.businesses.create` | nuevo | Registro asistido |
| `platform.users.view` / `platform.users.manage` | ✔ | Usuarios |
| `platform.superadmins.manage` | ✔ | Equipo de Cumavi |
| `platform.metrics.view` | nuevo | Inicio |
| `platform.audit.view` | nuevo | Auditoría |
| `platform.plans.manage` | nuevo (B11) | Planes |
| `platform.subscriptions.view` / `.manage` | nuevo (B11) | Suscripciones y cobros |

## 6. Fases

| Fase | Contenido | Backend | Tamaño |
|---|---|---|---|
| A1 | Login, inicio básico, negocios (lista, detalle, suspender, reactivar), usuarios (lista, desactivar) | B1 ✔ + BP1 | M · **Hecho** (2026-10-14, datos simulados) |
| A2 | Métricas completas, detalle de usuario, cerrar sesiones, equipo de Cumavi, auditoría | BP2–BP5 | M · **Hecho** (2026-10-17, datos simulados) |
| A3 | Registro asistido, notas internas, (solicitudes si se decide) | BP6–BP7 | M · **Hecho** (2026-10-17, datos simulados; sin solicitudes) |
| A4 | Planes, suscripciones, cobros manuales | B11 | L · **Hecho** (2026-10-28, datos simulados) |

## 7. Lo que el panel necesita del backend

| # | Pedido | Fase |
|---|---|---|
| BP1 | `GET /v1/admin/me` → `{user, role, permissions[]}` | A1 |
| BP2 | Filtros y orden en `GET /v1/admin/businesses` (tipo, departamento, actividad, fecha de registro) y métricas por negocio (ya previstas en plataforma.md §2) | A1–A2 |
| BP3 | `GET /v1/admin/metrics?weeks` (series y totales de la plataforma, §7.2) | A2 |
| BP4 | `GET /v1/admin/audit-logs` con filtros | A2 |
| BP5 | `GET /v1/admin/users/{id}` con identidades, membresías y dispositivos; `POST /v1/admin/users/{id}/sign-out-all` | A2 |
| BP6 | `POST /v1/admin/businesses` (registro asistido) con invitación de dueño | A3 |
| BP7 | `GET/POST /v1/admin/businesses/{id}/notes` | A3 |
| BP8 | Planes, suscripciones, cobros y datos de pago (`/v1/admin/plans`, `/subscriptions`, `/subscription-invoices`, `/billing-settings`), el trabajo diario que emite los cobros y el modo solo lectura (§7.4) | A4 (B11) |
| BP9 | `CORS_ORIGINS` con el dominio del superadmin | A1 |
| BP10 | Equipo de Cumavi: `/v1/admin/superadmins` (lista, agregar, cambiar rol, quitar) y `/v1/admin/roles`, con TEAM-R1 y TEAM-R2 | A2 |

### 7.1 Contratos que usa A1 (propuestos)

Así consume hoy el superadmin `/v1/admin/*` (tipos en
`apps/superadmin/src/features/*/domain`). Si el backend responde distinto, se
ajustan esos tipos y la implementación HTTP; las pantallas no cambian.

**Lo que responde hoy el backend (2026-12-17).** Las filas de
`GET /v1/admin/businesses?q&status&page&limit` traen `{id, name, slug, status,
suspendedReason, owner: {id, name, phone}, branchCount, memberCount,
createdAt}` (celular de 8 dígitos, sin `+591`), sin rubro, ciudad ni métricas.
`GET /v1/admin/businesses/{id}` es el perfil del negocio, sin dueño, cifras ni
sucursales. `http-businesses-repository.ts` junta los dos y el panel oculta lo
que falta. Suspender pide `{reason}` (3 a 500 caracteres; el panel pide 10) y
reactivar acepta `{note?}`. Además existe
`POST /v1/admin/users/{id}/reset-password` → `{temporaryPassword}`
(`platform.users.manage`), que el detalle usa para el dueño. Lo de abajo sigue
siendo el contrato propuesto.

`GET /v1/admin/businesses?q&status&page&limit` → `data = {items, total, page, limit}`,
ordenados del más nuevo al más viejo. `q` busca en nombre, slug, NIT, ciudad y
celular o nombre del dueño. Cada ítem:

```json
{ "id": "…", "slug": "ferreteria-el-tornillo", "name": "Ferretería El Tornillo",
  "type": "hardware", "department": "santa_cruz", "city": "Santa Cruz de la Sierra",
  "status": "active", "taxId": "4433221",
  "owner": { "id": "…", "displayName": "Marco Antonio Rojas", "phone": "+59170011223", "email": null },
  "createdAt": "2026-10-01T12:30:00Z",
  "metrics": { "branches": 3, "members": 7, "products": 412,
               "sales30d": { "count": 530, "amount": 96430.75 },
               "lastActivityAt": "2026-10-14T19:12:00Z" } }
```

`GET /v1/admin/businesses/{id}` → lo mismo, más
`branches: [{id, name, code, city, zone, isActive, isDefault}]`,
`onlineStoreEnabled`, `suspendedAt` y `suspendedReason`. 404 `businessNotFound`.

`POST /v1/admin/businesses/{id}/suspend` `{reason}` (mínimo 10 caracteres,
ADM-R2) y `POST …/reactivate` `{}`: la respuesta no se usa (el panel vuelve a
pedir el detalle).

Inicio cuenta los negocios por estado con `limit=1` y el `total` de cada lista
(`?status=active|suspended|closed`), hasta que exista BP3.

`GET /v1/admin/users?q&status=active|inactive&page&limit` → página de:

```json
{ "id": "…", "displayName": "Carla Mamani", "phone": "+59176543211", "email": null,
  "isActive": true, "signInMethods": ["phone", "google.com"],
  "memberships": [{ "businessId": "…", "businessName": "Illimani Store",
                    "roleName": "Encargado de sucursal", "isOwner": false }],
  "createdAt": "…", "lastLoginAt": "…" }
```

`PATCH /v1/admin/users/{id}` `{isActive, reason?}` (`reason` obligatorio al
desactivar). El panel no deja que un superadmin se desactive a sí mismo.

### 7.2 Contratos que usa A2 (propuestos)

Tipos en `apps/superadmin/src/features/{metrics,team,audit,users,businesses}/domain`.

- `GET /v1/admin/metrics?weeks` (BP3) →
  `{businesses: {total, byStatus, new7d, new30d}, signups: [{week, count}], activity: {selling7d, selling30d, signedIn7d, active}, byType: [{type, count}], byDepartment: [{department, count}], usage: {sales: {count, amount}, orders: {count, amount}, onlineStores}, recent: [{id, name, lastActivityAt}], users: {total, active, new30d}}`.
  `week` es el lunes (fecha de Bolivia) y la serie incluye las semanas sin
  registros.
- `GET /v1/admin/businesses` (BP2) acepta además
  `type`, `department`, `activity=selling|idle|new` y `sort=recent|sales|name`,
  y `metrics` trae también `orders30d: {count, amount}`, `lastSaleAt` y
  `onlineStore`.
- `GET /v1/admin/users/{id}` (BP5) → lo de la lista más
  `identities: [{method, identifier, linkedAt}]`,
  `devices: [{id, platform: android | ios | web, name, appVersion, lastSeenAt}]`,
  `activeSessions`, `deactivatedAt` y `deactivatedReason`;
  `POST /v1/admin/users/{id}/sign-out-all {reason}` revoca todas sus familias
  de refresh. 404 `userNotFound`.
- Equipo (BP10, nuevo): `GET /v1/admin/superadmins` →
  `[{userId, name, phone, email, role: {id, name}, isActive, addedAt, addedBy, lastLoginAt}]`;
  `POST {identifier, roleId}` (celular o email de una cuenta existente),
  `PATCH /{userId} {roleId}`, `DELETE /{userId}`; `GET /v1/admin/roles` →
  `[{id, name, description, permissions, memberCount}]`. Reglas propuestas:
  **TEAM-R1** nadie cambia ni quita su propio acceso (`cannotChangeSelf`);
  **TEAM-R2** siempre queda un administrador de plataforma activo (un rol
  con `platform.superadmins.manage`, `lastPlatformAdmin`).
- `GET /v1/admin/audit-logs?group&actorId&targetId&from&to&cursor&limit`
  (BP4) →
  `{items: [{id, at, action, actorId, actorName, targetType: business | user, targetId, targetName, reason, from, to, ip}], nextCursor}`.
  `action`: `business.suspended`, `business.reactivated`,
  `user.deactivated`, `user.reactivated`, `user.sessions_revoked`,
  `superadmin.added`, `superadmin.role_changed`, `superadmin.removed`;
  `group`: `businesses`, `users`, `team`.
- Códigos de error nuevos propuestos: `userNotFound`, `accountInactive`,
  `alreadySuperadmin`, `lastPlatformAdmin`, `cannotChangeSelf`,
  `invalidIdentifier`, `roleNotFound`, `memberNotFound`.

### 7.3 Contratos que usa A3 (propuestos)

Tipos en `apps/superadmin/src/features/businesses/domain/registration.ts`.

- `POST /v1/admin/businesses` (BP6) con
  `{name, type, department, city, taxId, slug, categories: [string], paymentMethods: [cash | qr | card | bank_transfer], owner: {phone, name}, note}`
  → el detalle del negocio (como `GET /v1/admin/businesses/{id}`) con
  `owner: {id: null, displayName, phone, email: null}` y
  `ownerInvitation: {phone, name, invitedBy, createdAt, expiresAt}`. Crea lo
  mismo que NEG-R3 (configuración, sucursal principal, Caja 1, métodos,
  categorías, roles de plantilla, tienda deshabilitada) **sin** la membresía
  del dueño. Errores: `businessNameTooShort`, `invalidTaxId`,
  `salesCategoryRequired`, `paymentMethodRequired`, `invalidMobileNumber`,
  `slugTaken`, `slugReserved` y nuevos propuestos `businessTypeRequired`,
  `departmentRequired`, `cityRequired`, `invalidSlug`, `fullNameRequired`.
- **ADM-R5** (propuesta): la invitación de dueño vale 7 días; quien entra con
  ese celular (cuenta nueva o existente) la ve al iniciar sesión y, al
  aceptarla, queda como dueño (`is_owner`, rol Administrador, todas las
  sucursales); si ya tenía cuenta se usa su nombre. Hasta entonces el
  negocio no tiene miembros.
- `POST /v1/admin/businesses/{id}/owner-invitation` renueva la invitación
  pendiente por 7 días (`invitationNotFound` si ya no hay).
- `GET /v1/admin/businesses/{id}/notes` → `[{id, text, authorId, authorName, createdAt}]`,
  la más nueva primero; `POST {text}` (hasta 1000 caracteres, `noteRequired`,
  `noteTooLong`) (BP7).
- Los ítems de `GET /v1/admin/businesses` traen `ownerInvitation` (o `null`).
- La auditoría (BP4) suma `business.created` (con `to` = nombre del dueño
  invitado) y `business.owner_invited`.

### 7.4 Contratos que usa A4 (propuestos, BP8)

Tipos en `apps/superadmin/src/features/subscriptions/domain/subscription.ts`.

- `GET /v1/admin/plans` → `[{id, name, description, price, intervalMonths, trialDays, isDefault, isActive, subscriberCount, createdAt}]`;
  `POST /v1/admin/plans` y `PATCH /v1/admin/plans/{id}` con
  `{name, description, price, intervalMonths (1|3|6|12), trialDays (0–365), isDefault, isActive}`.
  Siempre hay un plan por defecto y se ofrece. Errores `planNameRequired`,
  `planNameTaken`, `invalidPrice`, `invalidInterval`, `invalidTrialDays`,
  `defaultPlanRequired`, `defaultPlanInactive`, `planNotFound`.
- `GET /v1/admin/subscriptions?q&status&reported&endingSoon&page&limit` →
  página de
  `{businessId, businessName, businessSlug, ownerName, ownerPhone, plan: {id, name, price, intervalMonths}, status, startedAt, trialEndsAt, paidThrough, periodEnd, graceEndsAt, pendingInvoice, paymentReport, lastPaymentAt, cancelledAt, cancelReason}`,
  ordenada por `periodEnd` (lo que vence antes, primero). `q` busca por
  nombre, slug, dueño o celular; `reported=true`, con un pago informado sin
  revisar; `endingSoon=true`, pruebas que terminan en 14 días.
- `GET /v1/admin/subscriptions/summary` →
  `{mrr, byStatus, trialsEnding, overdue: {count, amount}, collectedThisMonth: {count, amount}, pendingReports}`
  (`mrr`: Bs por mes de los activos y con pago vencido).
- `GET /v1/admin/subscriptions/{businessId}` → lo mismo más `invoices`, el más
  nuevo primero.
- `POST /v1/admin/subscriptions/{businessId}/payments`
  `{periods, method (qr|bank_transfer|cash), reference, paidAt, reportId}`
  (SUS-R5, SUS-R7): si el cobro pendiente cubre los mismos periodos, lo paga;
  si no, lo anula (`voidCause: replaced`) y emite uno pagado. Con `reportId`
  confirma el pago informado (y guarda su foto como `proofUrl`). Errores
  `subscriptionCancelled`, `invalidPeriods`, `invalidPaidAt`,
  `paidAtInFuture`, `referenceTooLong`, `reportNotFound`.
- `POST …/{businessId}/extend-trial` `{days (7|15|30), reason}`
  (`trialAlreadyPaid`, `invalidDays`); `POST …/courtesy` `{periods (1–3), reason}`
  → cobro pagado de Bs 0 con `method: courtesy` y el motivo en `note`;
  `POST …/plan` `{planId}` (`planInactive`); `POST …/cancel` `{reason}`;
  `POST …/resume` (`subscriptionNotCancelled`);
  `POST …/payment-report/reject` `{reason}`. Los motivos tienen al menos 10
  caracteres (`reasonRequired`).
- `GET /v1/admin/subscription-invoices?q&status (pending|overdue|paid|void)&page&limit`
  → página de
  `{id, number, businessId, businessName, planName, periods, periodStart, periodEnd, amount, status, issuedAt, dueAt, paidAt, method, reference, proofUrl, recordedBy, note, voidedAt, voidCause, voidReason}`
  más `totalAmount` de todo lo filtrado (sin los anulados, salvo con
  `status=void`). `voidCause`: `manual`, `replaced`, `trial_extended`,
  `courtesy`, `cancelled`. `POST /v1/admin/subscription-invoices/{id}/void`
  `{reason}` (`invoiceNotPending`, `invoiceNotFound`).
- `GET/PATCH /v1/admin/billing-settings`
  `{bankName, accountNumber, accountHolder, whatsapp}` y
  `POST /v1/admin/billing-settings/qr` (multipart) →
  `{bankName, accountNumber, accountHolder, whatsapp, qrImageUrl, updatedAt}`
  (`billingDetailsRequired`, `invalidMobileNumber`): los datos de pago que ve
  el dueño en su panel.
- Permisos: lectura con `platform.subscriptions.view`; acciones con
  `platform.subscriptions.manage`; planes y datos de pago con
  `platform.plans.manage`.
- Un trabajo diario emite los cobros (SUS-R6); el registro (NEG-R3 y BP6) crea
  la suscripción en prueba (SUS-R1).
- La auditoría (BP4) suma el grupo `subscriptions`:
  `subscription.payment_recorded` (`to` = número del cobro),
  `subscription.invoice_voided`, `subscription.trial_extended` (`to` = nueva
  fecha `YYYY-MM-DD`), `subscription.courtesy_granted`,
  `subscription.plan_changed` (`from` → `to`), `subscription.cancelled`,
  `subscription.resumed`, `subscription.report_rejected`, y `plan.created`,
  `plan.updated`, `billing.updated` con `targetType: plan`.

## 8. Fuera de alcance

- Entrar como un negocio para darle soporte (impersonar).
- Moderación del marketplace (fase 2).
- Pasarela de pago automática y facturación SIN de la suscripción.
- Comparar negocios entre sí con datos de ventas en detalle.

## 9. Preguntas abiertas

- ~~Modelo de precios del SaaS~~: decidido el 2026-10-27 (D28), prueba
  gratis de 90 días y Bs 100 al mes (§4.4).
- ¿Los registros desde la app quedan activos al instante o pasan por revisión?
  Propuesta: activos al instante (la estrategia es sumar negocios) y el equipo
  los acompaña desde la lista.
- ¿Qué pasa al vencer la gracia: modo solo lectura o suspensión? Los paneles
  ya lo muestran como solo lectura (SUS-R3); falta confirmarlo con el backend
  y la app.
- ¿Soporte con acceso a los datos del negocio con consentimiento del dueño?
  Posterior; si se hace, con permiso explícito, tiempo limitado y auditoría.
