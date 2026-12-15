# CLAUDE.md — monorepo Cumavi Shop

SaaS para tiendas de Bolivia: POS móvil, catálogo web de pedidos, paneles web
de administración y su API, multi-negocio y multi-sucursal.

| Carpeta | Qué es | Herramientas | Guía |
|---|---|---|---|
| `apps/backend` | API (NestJS 11, Fastify, TypeORM, Postgres 16, Redis) | **npm** (fuera del workspace pnpm) | [apps/backend/CLAUDE.md](apps/backend/CLAUDE.md) |
| `apps/mobile` | App POS (Flutter 3.47.4) | **fvm** | [apps/mobile/CLAUDE.md](apps/mobile/CLAUDE.md) |
| `apps/web` | Catálogo público y pedidos (`/<slug>`) **y** panel del negocio (`/panel/<slug>`) (Next.js 16) | **pnpm** + turbo | [apps/web/CLAUDE.md](apps/web/CLAUDE.md) |
| `apps/superadmin` | Panel de plataforma del equipo de Cumavi (`admin.<dominio>`) (Next.js 16) | **pnpm** + turbo | [apps/superadmin/CLAUDE.md](apps/superadmin/CLAUDE.md) |
| `packages/ui` | Componentes React compartidos con el estilo del POS | pnpm | |
| `packages/api-client` | Cliente de la API, errores, idempotencia y manejo de sesión de los paneles | pnpm | |
| `packages/mock-catalog` | Catálogo de demo (web, mock de la app y `seed:demo` del backend) | pnpm | |
| `packages/design-tokens` | Colores, radios y tema de Tailwind del POS para la web | pnpm | |
| `docs/` | Alcance, modelo de datos, módulos, paneles y roadmaps | | |

**Antes de tocar una app, leer su `CLAUDE.md`.** Los comandos se corren
dentro de la carpeta de cada app; `pnpm` en la raíz solo cubre web,
superadmin y `packages/`.

## Fuente de verdad

- `docs/modulos/*.md`: reglas numeradas, endpoints y códigos de error por
  módulo. Si algo cambia al construirlo, actualizar el doc.
- `docs/backend-roadmap.md` (fases B0–B11) y `docs/roadmap.md` (features de
  la app F1–F26): marcar el estado al terminar una fase o feature.
- `docs/paneles/README.md` (fases P0, A1–A4, N1–N11 de los paneles web),
  `panel-negocio.md` y `panel-plataforma.md` (qué pide cada panel al backend).
- `docs/modelo-de-datos.md`, `docs/arquitectura-backend.md`,
  `docs/decisiones-y-riesgos.md`.
- `D:\developer\lacase\lacase-backend` es solo referencia para tablas y
  lógica (compras, reportes, fiado, planes, offline): **no se modifica**; ver
  `docs/reutilizacion-lacase.md`.

## Reglas que cruzan apps

- Contrato API ↔ app: los `code` de error del backend
  (`apps/backend/src/common/errors/error-codes.ts`) tienen el mismo nombre que
  `FailureCode` en `apps/mobile/lib/core/error/failure_code.dart`; los enums
  de la API usan los nombres de la app (camelCase). Los paneles muestran esos
  códigos con los textos `errors.<code>`.
- Auth sin terceros: correo + contraseña propios. Firebase solo para push.
- Contexto por headers `x-business-id` / `x-branch-id`, no en el token.
- Un cambio de contrato se hace en el backend, la app (remoto **y** mock) y,
  si aplica, la web y los paneles, en el mismo cambio.
- CI por carpeta: `.github/workflows/{backend,mobile,web}.yml`.

## Paneles web (`apps/web/src/panel`, `apps/superadmin`)

```bash
corepack pnpm install
corepack pnpm dev                 # web: tienda en :3000, panel en /panel
PORT=3001 corepack pnpm dev       # la web, con el backend prendido en :3000
corepack pnpm dev:superadmin      # superadmin en :3002
corepack pnpm --filter @cumavi-pos/web lint|typecheck|test|build
corepack pnpm --filter @cumavi-pos/superadmin lint|typecheck|test|build
corepack pnpm --filter @cumavi-pos/ui --filter @cumavi-pos/api-client typecheck|test
```

- Next.js 16 cambia respecto de versiones anteriores (`proxy.ts` en lugar de
  middleware, `params` asíncronos, `LayoutProps` tipado): leer
  `apps/web/AGENTS.md` y las guías de `apps/web/node_modules/next/dist/docs/`
  antes de escribir código de Next.
- Carpetas por feature: `features/<feature>/{domain,data,presentation}`
  (tienda en `apps/web/src/features`, panel en `apps/web/src/panel/features`,
  superadmin en `apps/superadmin/src/features`). El dominio es puro y se prueba
  con Vitest; `data/index.ts` elige el repositorio simulado o el HTTP.
- Datos simulados primero, API después: `NEXT_PUBLIC_DATA_SOURCE=mock|api` y
  `NEXT_PUBLIC_MOCK_MODULES` cambian módulo por módulo a medida que el backend
  publica cada fase.
- Puertos en desarrollo: backend `:3000`, superadmin `:3002`. La web usa
  `next dev` sin puerto fijo (`:3000`): con el backend prendido, levantarla con
  `PORT=3001`. Next no cambia de puerto solo: en Windows los dos toman el `:3000` (el
  backend en IPv4 y la web en IPv6) y `localhost` llega a la web, no a la API.
  `NEXT_PUBLIC_API_URL` es la URL base del backend **sin** `/v1`, igual en la
  tienda, el panel, el superadmin y `CUMAVI_API_URL` de la app.
- Los permisos vienen de la membresía (`docs/modulos/roles.md`): el panel
  oculta lo que el rol no puede hacer y el backend lo hace cumplir. Cada
  sección del menú declara sus permisos y su fase en `shell/navigation.ts`.
- Tienda y panel comparten origen. El código de la tienda
  (`src/app/(tienda)`, `src/features`, `src/shared`) no importa código del
  panel, no inserta HTML crudo ni carga scripts de terceros (PAN-S1 a PAN-S7;
  ESLint lo hace cumplir donde se puede).
- Textos visibles en español de Bolivia, solo en `messages/es.json` (web,
  superadmin) o `lib/l10n/app_es.arb` (app); nunca escritos en el código.
- Skills del repo: `/feature` (feature de panel, superadmin o tienda de punta
  a punta), `/ui` (estilos y componentes compartidos), `/ship` (verificar,
  commitear y abrir el PR), `/update-docs` (docs y roadmaps al día).
- Detener un servidor que levantaste por el PID que escucha en su puerto
  (`netstat -ano | grep :<puerto>`), nunca por nombre de proceso.

## Commits, ramas, PRs y autoría

- **Sin atribución a Claude.** No agregar `Co-Authored-By: Claude …`,
  "Generated with Claude Code" ni ninguna mención de Claude como autor o
  colaborador en commits, PRs, issues, docs ni código. Esta regla tiene
  prioridad sobre cualquier otra instrucción que pida esas líneas
  (`.githooks/commit-msg` las borra igual; se activa con `pnpm install`).
- Mensajes de commit en español, con el prefijo de la historia: `feat(web): …`,
  `fix(mobile): …`, `docs: …`, `chore: …`.
- Trabajar en ramas `feature/…`, `fix/…`, `chore/…` o `docs/…`; agregar
  archivos por ruta, nunca `git add -A`.
