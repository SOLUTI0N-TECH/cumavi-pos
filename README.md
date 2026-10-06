# Cumavi Shop · Backend

API del POS y del catálogo en línea de Cumavi Shop: multi-negocio,
multi-sucursal. NestJS 11 (Fastify) + TypeORM + PostgreSQL 16 + Redis.

El alcance funcional, el modelo de datos y el roadmap están en el repositorio
de la app: `cumavi-pos/docs` (`arquitectura-backend.md`,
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
