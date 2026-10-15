# CUMAVI POS

Monorepo of the CUMAVI point of sale. The backend (`cumavi-shop-backend`,
NestJS) is built by another person in another repo; this repo holds the
clients and their docs.

| Path | What | Stack |
|---|---|---|
| `apps/mobile` | POS app for the business (Flutter, fvm) | Flutter 3.47.4, Cubits, go_router, get_it |
| `apps/web` | Public store (`/<slug>`) **and** business panel (`/panel/<slug>`) | Next.js 16, React 19, Tailwind v4, next-intl |
| `apps/superadmin` | Cumavi team panel (`admin.<domain>`) | Next.js 16, same stack |
| `packages/ui` | Shared React components in the POS style | React + Tailwind |
| `packages/api-client` | API client, errors, idempotency, session handlers | TypeScript |
| `packages/design-tokens` | Colors, radii and Tailwind theme mirrored from the app | CSS |
| `packages/mock-catalog` | Demo store data shared by app, web and backend seed | JSON |

Read before working on a part:
- Scope and decisions: `docs/README.md`, `docs/paneles/README.md` (panels),
  `docs/modulos/*.md` (backend contract per module), `docs/decisiones-y-riesgos.md`.
- Next.js 16 differs from older versions (`proxy.ts` instead of middleware,
  async `params`, typed `LayoutProps`). Read `apps/web/AGENTS.md` and the guides
  in `apps/web/node_modules/next/dist/docs/` before writing Next code.

## Commands (Windows: pnpm comes through corepack)

```bash
corepack pnpm install
corepack pnpm dev                 # web: store on :3000, panel on /panel
corepack pnpm dev:superadmin      # superadmin on :3001
corepack pnpm --filter @cumavi-pos/web lint|typecheck|test|build
corepack pnpm --filter @cumavi-pos/superadmin lint|typecheck|test|build
corepack pnpm --filter @cumavi-pos/ui --filter @cumavi-pos/api-client typecheck|test
cd apps/mobile && fvm flutter analyze && fvm flutter test
```

Stop a server you started by the PID listening on its port
(`netstat -ano | grep :<port>`), never by process name.

## Language

- Code, identifiers, code comments and commit messages: **English**.
- User-facing texts: **Spanish (Bolivia)**, only in `messages/es.json` (web,
  superadmin) or `lib/l10n/app_es.arb` (mobile). No hard-coded UI strings.
- Docs under `docs/`: Spanish (decision D22); `docs/roadmap.md` stays in English.

## Commits and branches

- Conventional commits like the history: `feat(web): …`, `fix(mobile): …`,
  `refactor(ui): …`, `docs: …`, `chore: …`. Imperative summary, a body that
  lists the main changes.
- **Never add `Co-Authored-By` or "Generated with Claude Code" lines.**
  `.githooks/commit-msg` strips them anyway (enabled by `pnpm install`).
- Work on `feature/…`, `fix/…`, `chore/…` or `docs/…` branches; stage files by
  path, never `git add -A`.

## Architecture rules

- Feature folders: `features/<feature>/{domain,data,presentation}` (web store
  in `apps/web/src/features`, panel in `apps/web/src/panel/features`,
  superadmin in `apps/superadmin/src/features`). Domain is pure and tested with
  Vitest; `data/index.ts` picks the mock or HTTP repository.
- Mock first, API later: `NEXT_PUBLIC_DATA_SOURCE=mock|api` and
  `NEXT_PUBLIC_MOCK_MODULES` switch module by module as backend phases land.
- Permissions come from the membership (`docs/modulos/roles.md`); the panel
  hides what the role cannot do, the backend enforces it. Navigation sections
  declare their permissions and phase in `shell/navigation.ts`.
- API errors carry the backend `code` (same names as the app's `FailureCode`);
  show them through `errors.<code>` texts.
- Store and panel share an origin. Store code (`src/app/(tienda)`,
  `src/features`, `src/shared`) must not import panel code, render raw HTML or
  load third-party scripts (PAN-S1 to PAN-S7, enforced by ESLint where possible).

## Skills of this repo

- `/feature` — build a panel, superadmin or store feature end to end.
- `/ui` — styles and shared components (POS look).
- `/ship` — verify, commit and open the PR.
- `/update-docs` — keep the Spanish docs and roadmaps in sync.
