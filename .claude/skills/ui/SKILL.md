---
name: ui
description: Styles and shared components of the CUMAVI web apps (store, business panel, superadmin) — the POS look from packages/design-tokens and the components in packages/ui. Use when building or changing any screen, adding a shared component, or when the user asks about colors, spacing, typography or how something should look.
---

# /ui — the CUMAVI POS look on the web

## Source of truth

- Colors and radii: `apps/mobile/lib/core/theme` (AppColors, AppRadius) →
  mirrored in `packages/design-tokens/tokens.css`. Change both together.
- Tailwind theme: `packages/design-tokens/theme.css` (imported by each app's
  `globals.css`, which also has `@source "…/packages/ui/src"`).
- Typeface: Outfit (`next/font`, variable `--font-outfit`).

## Tokens as Tailwind utilities

| Use | Classes |
|---|---|
| Primary (charcoal ink) | `bg-ink text-white`, hover `bg-ink-strong` |
| Page / surfaces | `bg-background` (#F2F2F2), `bg-surface` (white), `bg-surface-muted` |
| Text | `text-primary`, `text-secondary`, `text-placeholder` |
| Lines | `border-divider` (cards), `border-border-soft` (inputs, chips) |
| States | `success|warning|error|info` with `-text` and `-surface` |
| Accents | `gold`, `violet` (superadmin tag, payment types, chart series) |
| Radii | cards `rounded-2xl`/`rounded-3xl`, inputs `rounded-lg`, buttons and chips `rounded-full` |

Never write hex colors or arbitrary colors in feature code.

## Components (`@cumavi-pos/ui`)

AppShell (+ SidebarSection, navItemClasses, useAppShell), PageHeader, Card,
CardHeader, StatCard, Button (`primary|secondary|ghost|success|danger`,
`sm|md|lg`, `loading`), buttonClasses (links that look like buttons), Input,
Field (+ fieldMessageId for `aria-describedby`), Chip, StatusPill (tones),
Dialog, Sheet, DropdownMenu*, EmptyState, Skeleton, Spinner, Avatar,
QuantityStepper; `cn`, `formatMoney` (`@cumavi-pos/ui/money`).

Rules for the package:
- Components take every text as a prop: no next-intl inside `packages/ui`.
- Accessible by default: Radix primitives for dialogs and menus, labels tied to
  inputs, `aria-*` for loading and invalid states, visible focus.
- A new component goes in `packages/ui/src`, is exported from `src/index.ts`,
  and is only added when a screen needs it (DataTable, DateRangePicker,
  Combobox and charts are planned in `docs/paneles/README.md` §4).

## Panel layout and density

- Desktop first (1280 px content column), usable on tablet and phone (the
  sidebar becomes a sheet).
- Dense controls in toolbars and tables: `Button size="sm"`, 40 px rows,
  `divide-divider` lists; forms keep `md` inputs.
- Page = `PageHeader` (title, description, actions) + cards or a table.
- Status as `StatusPill`; amounts `tabular-nums`; money as `Bs 1.229,00`.
- Store pages keep the mobile-first catalog style already in `apps/web/src/features`.

## Check

Run the app and look at it (light theme only in v1), at 1280 px and at phone
width; read the console for errors and CSP violations.
