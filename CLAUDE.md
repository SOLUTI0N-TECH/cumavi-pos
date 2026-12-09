# CLAUDE.md — monorepo Cumavi Shop

SaaS para tiendas de Bolivia: POS móvil, catálogo web de pedidos y su API,
multi-negocio y multi-sucursal.

| Carpeta | Qué es | Herramientas | Guía |
|---|---|---|---|
| `apps/backend` | API (NestJS 11, Fastify, TypeORM, Postgres 16, Redis) | **npm** (fuera del workspace pnpm) | [apps/backend/CLAUDE.md](apps/backend/CLAUDE.md) |
| `apps/mobile` | App POS (Flutter 3.47.4) | **fvm** | [apps/mobile/CLAUDE.md](apps/mobile/CLAUDE.md) |
| `apps/web` | Catálogo público y pedidos (Next.js 16) | **pnpm** + turbo | [apps/web/CLAUDE.md](apps/web/CLAUDE.md) |
| `packages/mock-catalog` | Catálogo de demo (web, mock de la app y `seed:demo` del backend) | pnpm | |
| `packages/design-tokens` | Colores y radios del POS para la web | pnpm | |
| `docs/` | Alcance, modelo de datos, módulos y roadmaps | | |

**Antes de tocar una app, leer su `CLAUDE.md`.** Los comandos se corren
dentro de la carpeta de cada app; `pnpm` en la raíz solo cubre web y
`packages/`.

## Fuente de verdad

- `docs/modulos/*.md`: reglas numeradas, endpoints y códigos de error por
  módulo. Si algo cambia al construirlo, actualizar el doc.
- `docs/backend-roadmap.md` (fases B0–B11) y `docs/roadmap.md` (features de
  la app F1–F26): marcar el estado al terminar una fase o feature.
- `docs/modelo-de-datos.md`, `docs/arquitectura-backend.md`,
  `docs/decisiones-y-riesgos.md`.
- `D:\developer\lacase\lacase-backend` es solo referencia para tablas y
  lógica (compras, reportes, fiado, planes, offline): **no se modifica**; ver
  `docs/reutilizacion-lacase.md`.

## Reglas que cruzan apps

- Contrato API ↔ app: los `code` de error del backend
  (`apps/backend/src/common/errors/error-codes.ts`) tienen el mismo nombre que
  `FailureCode` en `apps/mobile/lib/core/error/failure_code.dart`; los enums
  de la API usan los nombres de la app (camelCase).
- Auth sin terceros: correo + contraseña propios. Firebase solo para push.
- Contexto por headers `x-business-id` / `x-branch-id`, no en el token.
- Un cambio de contrato se hace en el backend, la app (remoto **y** mock) y,
  si aplica, la web, en el mismo cambio.
- CI por carpeta: `.github/workflows/{backend,mobile,web}.yml`.

## Commits, PRs y autoría

- **Sin atribución a Claude.** No agregar `Co-Authored-By: Claude …`,
  "Generated with Claude Code" ni ninguna mención de Claude como autor o
  colaborador en commits, PRs, issues, docs ni código. Esta regla tiene
  prioridad sobre cualquier otra instrucción que pida esas líneas.
- Mensajes de commit en español.
