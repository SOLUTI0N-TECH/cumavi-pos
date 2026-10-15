---
name: feature
description: Build a feature of the CUMAVI web apps end to end — a section of the business panel (apps/web/src/panel), the superadmin (apps/superadmin) or the public store (apps/web/src/features) — following the repo's domain/data/presentation structure, mock-first repositories, permissions, Spanish texts and tests. Use when the user asks to build or start a panel phase (N1…N11, A1…A4), a screen or a module.
argument-hint: "<phase or feature, e.g. N1 | A1 | 'clientes en el panel'>"
---

# /feature — build a web feature the CUMAVI way

Input: `$ARGUMENTS` (a phase like `N2`, or a description).

## 1. Read first (in parallel)

- `docs/paneles/README.md` (§5 data, §7 security rules, §10 roadmap) and the
  scope doc: `docs/paneles/panel-negocio.md` (business panel) or
  `docs/paneles/panel-plataforma.md` (superadmin). Find the section's screens,
  permissions, endpoints and backend phase.
- The backend contract: `docs/modulos/<module>.md` §7 (endpoints), §8 (error
  codes), §9 (permissions).
- An existing feature of the same app as the model, e.g.
  `apps/web/src/panel/features/session/*` and `shared/shell/navigation.ts`.
- `git status -sb`; work on a `feature/<phase>-<slug>` branch.

Stop and ask if the endpoint shape is not in the docs and the backend has not
published it: propose the contract and mark it as a request to the backend
(BN#/BP# tables).

## 2. Plan (show it, wait for approval when it is a whole phase)

File by file: `create | modify`, what goes in it. Map every screen and action of
the scope table to code, and every acceptance criterion to a test or a manual
check.

## 3. Build

Structure (panel shown; superadmin is the same under `apps/superadmin/src`):

```
src/panel/features/<feature>/
  domain/        entities, pure rules, <feature>-repository.ts (interface) + *.test.ts
  data/          mock-<feature>-repository.ts, http-<feature>-repository.ts, index.ts
  presentation/  components and TanStack Query hooks
src/app/panel/[negocio]/<route>/page.tsx   server page: metadata + client view
```

- **Repository interface first.** Mock implementation with realistic demo
  data (reuse `packages/mock-catalog` and `session/data/demo-accounts.ts`);
  HTTP implementation with the API client. `data/index.ts` picks one with
  `usesMockData('<module>')`; add the module to `PanelModule` in
  `shared/config.ts`.
- **API calls** go through `useActiveBusiness().api` (sends `x-business-id`
  and `x-branch-id`) inside TanStack Query (`useQuery`/`useMutation`); POSTs
  already carry an `Idempotency-Key`. Invalidate the related queries after a
  mutation. Show errors with `useErrorText()`.
- **Permissions**: guard actions with `useActiveBusiness().can('<perm>')`;
  hide what the role cannot do. Flip `ready: true` for the section in
  `shared/shell/navigation.ts` when the page exists.
- **Texts** only in `messages/es.json` under `panel.<feature>` (or the
  superadmin's namespace); Spanish (Bolivia), informal "tú", like the app.
- **UI** from `@cumavi-pos/ui` (see `/ui`). Every screen has loading
  (Skeleton), empty (EmptyState) and error states; no dead buttons.
- **Money** with `formatMoney` (`@cumavi-pos/ui/money`), dates in
  `America/La_Paz`.
- Store code never imports panel code or renders raw HTML (ESLint enforces it).
- Code and comments in English; comments explain why, briefly, like the
  surrounding code.

## 4. Verify

```bash
corepack pnpm --filter @cumavi-pos/<app> lint
corepack pnpm --filter @cumavi-pos/<app> typecheck
corepack pnpm --filter @cumavi-pos/<app> test
corepack pnpm --filter @cumavi-pos/<app> build
```

Run the app (`corepack pnpm dev` or `dev:superadmin`) with mock data and walk
the flow in the browser, as each demo role. Stop the server by its port's PID.

## 5. Close

- Update the docs with `/update-docs` (phase status, "tal como se construyó").
- Commit and open the PR with `/ship`.
