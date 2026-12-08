# Cumavi Shop · Backend

API del POS y del catálogo en línea de Cumavi Shop: multi-negocio,
multi-sucursal. NestJS 11 (Fastify) + TypeORM + PostgreSQL 16 + Redis.

El alcance funcional, el modelo de datos y el roadmap están en la carpeta
del monorepo: `docs/` en la raíz (`arquitectura-backend.md`,
`modelo-de-datos.md`, `backend-roadmap.md`, `modulos/*.md`).

## Requisitos

- Node 22 y npm 10
- Docker (Postgres y Redis)

## Puesta en marcha

```bash
cp .env.template .env            # y completar JWT_ACCESS_SECRET
docker compose up -d cumavi-postgres cumavi-redis
npm install
npm run migration:run
npm run seed                     # permisos y superadmin
npm run seed:demo                # negocio de prueba (solo desarrollo)
npm run start:dev                # http://localhost:3000/v1
```

- Swagger: http://localhost:3000/docs (fuera de producción)
- Salud: `GET /v1/health`
- Postgres de Docker expone el puerto **5433** en el host (para no chocar con
  un Postgres local). Crea también la base `cumavi_shop_test`.

## Entrar

El login es con correo y contraseña propios (sin Firebase ni otros
terceros):

```bash
curl -X POST localhost:3000/v1/auth/login -H 'content-type: application/json'   -d '{"email":"duena@illimani.test","password":"Demo1234"}'
```

Devuelve `accessToken`, `refreshToken`, el usuario y sus membresías. Las
rutas de negocio llevan `Authorization: Bearer …` y `x-business-id`; las de
sucursal, además, `x-branch-id`. Una cuenta nueva se crea con
`POST /v1/auth/register` (`displayName`, `email`, `password`, `phone`
opcional) y después registra su negocio con `POST /v1/businesses`.

Usuarios de `npm run seed:demo` (Illimani Store, sucursales C1 Sopocachi y
C2 Miraflores), todos con la contraseña `Demo1234`:

| Correo | Persona | Rol | Sucursales |
|---|---|---|---|
| duena@illimani.test | Carla Mamani | Dueña (Administrador) | todas |
| encargado@illimani.test | Luis Quispe | Encargado de sucursal | C1 |
| cajero@illimani.test | Ana Choque | Cajero / Vendedor | C1 |
| almacen@illimani.test | Jorge Rojas | Almacén | C1, C2 |

El demo también carga los 14 productos de
`packages/mock-catalog` del monorepo (variantes, fotos, SKU y stock en C1),
un precio propio en C2 y una transferencia C1 → C2 enviada para recibirla como
`almacen@illimani.test`. Las rutas de catálogo e inventario necesitan
`x-branch-id` (stock y precio de esa sucursal).

Caja y ventas de demo en C1 ("Caja 1"): una sesión de la mañana del encargado
ya cerrada (4 ventas, una con pago dividido, una salida de Bs 20 y un faltante
de Bs 5) y una sesión **abierta** de `cajero@illimani.test` con 5 ventas, una
anulada y una con devolución parcial. El cajero cierra "a ciegas" (no ve el
efectivo esperado); el encargado sí lo ve.

Tienda en línea de demo en `/v1/public/stores/illimani-store` (habilitada;
Sopocachi despacha los envíos) con 3 pedidos web en la bandeja de C1: nuevo,
confirmado con envío de Bs 15 y listo para cobrar. Las notificaciones push
necesitan `FIREBASE_CREDENTIALS_PATH`; sin credenciales solo se guardan en la
bandeja y se emiten por el socket (`/realtime`).

Superadmin: `SUPERADMIN_EMAIL` con la contraseña temporal
`SUPERADMIN_PASSWORD` (`npm run seed`; debe cambiarla con
`PUT /v1/me/password`). No hay recuperación por correo: el superadmin genera
una contraseña temporal con `POST /v1/admin/users/{id}/reset-password`.

Firebase (`FIREBASE_CREDENTIALS_PATH`) se usa solo para notificaciones push
(FCM); sin credenciales el push queda deshabilitado y las notificaciones
siguen llegando por la bandeja y el socket.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run start:dev` | API con recarga |
| `npm run build` / `npm run start:prod` | Compilar y correr |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` | Pruebas unitarias (`src/**/*.spec.ts`) |
| `npm run test:int` | Pruebas de integración contra `cumavi_shop_test` (borra y migra esa base) |
| `npm run migration:generate -- src/database/migrations/<Nombre>` | Migración desde las entidades |
| `npm run migration:run` / `migration:revert` | Aplicar / revertir |
| `npm run seed [Seeder]` | Seeders (sin nombre: todos los base) |

## API en Docker

```bash
docker compose --profile api up -d
```

## Convenciones

Ver `CLAUDE.md`.
