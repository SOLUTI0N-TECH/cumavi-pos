---
name: update-docs
description: Keep the CUMAVI POS docs in sync with the code — Spanish scope docs under docs/ (module template, numbered rules, backend requests), the panels roadmap, the backend and mobile roadmaps and the decisions log. Use after finishing a phase or feature, when a decision changes, or when the user asks to document, map scope or update a roadmap.
argument-hint: "<what changed, e.g. 'N1 done' | 'nueva decisión sobre X'>"
---

# /update-docs — docs that match the code

## Where things live

| Doc | Content | Language |
|---|---|---|
| `docs/README.md` | Index, glossary, module table | Spanish |
| `docs/vision-y-alcance.md` | Product, actors, phase-1 scope | Spanish |
| `docs/modulos/*.md` | Backend contract per module (16-part template) | Spanish |
| `docs/paneles/README.md` | Panels: decision, stack, structure, session, security rules PAN-S*, roadmap P0/N*/A* | Spanish |
| `docs/paneles/panel-negocio.md`, `panel-plataforma.md` | Scope per section, permissions, endpoints, backend requests BN*/BP* | Spanish |
| `docs/backend-roadmap.md` | Backend phases B0–B11 with "Tal como se construyó" notes | Spanish |
| `docs/roadmap.md` | Mobile features F1–F26 | **English** |
| `docs/decisiones-y-riesgos.md` | Decisions D*, open decisions, risks R* | Spanish |
| `README.md`, `CLAUDE.md` | How to run and work in the repo | Spanish / English |

## Rules

- Keep the existing structure and numbering: module docs follow the template
  in `docs/README.md` (0. Ficha … 16. Preguntas abiertas); rules are numbered
  per module (`CLI-R3`, `PAN-S2`) so PRs and tests can cite them. Never
  renumber existing ids; add the next one.
- Status words: **Planificado** · **En curso** · **Hecho** (mobile roadmap:
  Planned · In progress · Done), with the date (`2026-10-14`).
- When a phase is done, add a short "Tal como se construyó (fecha)" list:
  what exists, what differs from the plan, what is pending.
- A new decision goes to `decisiones-y-riesgos.md` (next D#, with the why);
  a decision that changes scope also updates the docs that described it.
- Requests to the backend go to the BN#/BP# tables (or the module's §7) with
  the phase that needs them; the backend developer reads them there.
- Plain, short Spanish; link files with relative paths; cite rules by id.
- Update "Última actualización" at the top of the docs you change.

## Finish

Show the changed sections, then commit with `/ship` as `docs: …` (English
message).
