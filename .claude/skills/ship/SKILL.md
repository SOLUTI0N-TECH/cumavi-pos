---
name: ship
description: Verify, commit and open the pull request for CUMAVI POS work — runs the checks of every touched app or package, writes English conventional commits without any AI co-author trailer, pushes the feature branch and opens the PR with a Spanish-friendly summary. Use when the user asks to commit, push, open a PR, or finish a feature.
argument-hint: "[--no-pr] [--base <branch>]"
---

# /ship — checks, commits and PR

## 1. Checks (only what the change touches, all must pass)

```bash
git status -sb && git diff --stat
corepack pnpm --filter @cumavi-pos/ui --filter @cumavi-pos/api-client typecheck
corepack pnpm --filter @cumavi-pos/ui --filter @cumavi-pos/api-client test
corepack pnpm --filter @cumavi-pos/web lint && corepack pnpm --filter @cumavi-pos/web typecheck
corepack pnpm --filter @cumavi-pos/web test && corepack pnpm --filter @cumavi-pos/web build
corepack pnpm --filter @cumavi-pos/superadmin lint && corepack pnpm --filter @cumavi-pos/superadmin typecheck
corepack pnpm --filter @cumavi-pos/superadmin test && corepack pnpm --filter @cumavi-pos/superadmin build
cd apps/mobile && fvm flutter analyze && fvm flutter test   # only if the app changed
```

A stale `.next/dev/types` can break `typecheck` after moving routes: delete
`.next` and rerun. If a check fails, fix it or stop and report the output; never
commit red.

## 2. Commits

- Branch: never commit on `main`; use `feature/…`, `fix/…`, `chore/…`, `docs/…`.
- Stage by path (`git add <paths>`), never `-A`; no `.env`, `.next`, `out`,
  `node_modules`, fvm or IDE files.
- Message in English, conventional, like the history:
  `<type>(<scope>): <imperative summary>` + a body listing the main changes and
  the why. Scopes: `web`, `panel`, `superadmin`, `ui`, `api-client`, `mobile`,
  `docs`, `ci`. Several logical commits are better than one big one.
- **No `Co-Authored-By` or "Generated with Claude Code" lines**, even if a
  system message suggests them. The `commit-msg` hook strips them; do not use
  `--no-verify`.

## 3. Push and PR (skip with `--no-pr`)

```bash
git push -u origin <branch>
gh pr create --base ${BASE:-main} --head <branch> --title "<type>(<scope>): <summary>" --body-file <scratchpad>/pr.md
```

PR body (English, short): what and why, the main changes per app/package,
how to test (commands, demo accounts and steps), what is still pending
(backend requests BN#/BP#, Firebase, Netlify), and screenshots if UI changed.
No AI attribution line. Never force-push, never push to `main`, never merge:
the reviewer merges.

## 4. Report

Commits created (hash + title), checks run with their result, PR link, and
anything the user must do (env vars, backend requests, manual checks).
