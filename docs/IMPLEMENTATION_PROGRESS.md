# QFast — Implementation Progress

Living tracker. Statuses: Not started · In progress · Completed · Blocked. Last updated 2026-11-30.

## Tasks

| # | Task | Module | Pri | Status | Files | Tests performed | Remaining issues |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Product audit | Docs | P0 | Completed | `docs/PRODUCT_AUDIT.md` | Ran API + web on a local DB, existing tests, builds | — |
| 2 | Migration baseline + forward migration | DB | P0 | Completed | `packages/database/prisma/migrations/*` | Applied from empty; `migrate diff --exit-code` shows no drift | Production must be baselined (R-2) |
| 3 | CORS allow-list, preflight cache | API | P0 | Completed | `src/common/cors.ts`, `src/main.ts` | Unit test (prod vs dev origins) | — |
| 4 | Global + auth rate limiting, trust proxy | API | P0 | Completed | `app.module.ts`, `auth.controller.ts` | Integration: 12 logins → 429 | Limits are per instance (in-memory) |
| 5 | Authenticated realtime rooms | API/Web | P0 | Completed | `events.gateway.ts`, `events.module.ts`, `lib/realtime.ts` | Browser: KDS status change reached POS without reload | — |
| 6 | Archive sold menu items instead of FK 500 | Menu | P0 | Completed | `menu.service.ts` | Integration test | — |
| 7 | Mask phone on public order view | Orders | P0 | Completed | `orders.service.ts`, `common/phone.ts` | Integration + unit | — |
| 8 | Table create/edit/delete → managers | Tables | P0 | Completed | `tables.service.ts` | Integration (waiter → 403) | — |
| 9 | Order lifecycle guard | Orders | P0 | Completed | `order-state.ts`, `orders.service.ts` | Unit + integration | — |
| 10 | Health endpoints, graceful shutdown, Swagger off in prod | API | P0 | Completed | `health.module.ts`, `main.ts` | Integration | — |
| 11 | Bill engine in paise with discount allocation | Orders | P1 | Completed | `orders/bill.ts` | 12 unit tests | — |
| 12 | POS API (create/add/void/discount/tender/cancel/refund/move/merge/close/list/floor) | Orders | P1 | Completed | `pos.service.ts`, `pos.controller.ts`, `pos.dto.ts` | 13 integration tests incl. concurrency | — |
| 13 | Audit log writer | Platform | P1 | Completed | `audit/audit.module.ts` | Asserted in integration test | No standalone audit screen |
| 14 | Per-dish GST rate | Menu | P1 | Completed | `create-item.dto.ts`, `menu.service.ts`, menu page | Integration (tax totals) | Existing dishes stay at 0% until edited |
| 15 | Inventory: items, ledger, adjust/wastage/count, recipes, suppliers, POs, usage | Inventory | P2 | Completed | `modules/inventory/*` | 3 integration + 2 unit tests; browser receipt check | No usage report screen |
| 16 | Design tokens + primitives + dialog | Web | P1 | Completed | `globals.css`, `tailwind.config.ts`, `components/ui/*` | Type check, visual review | Older pages not migrated (R-6) |
| 17 | App shell (role nav, mobile tab bar, skip link) | Web | P1 | Completed | `dashboard/layout.tsx`, `lib/session.tsx` | Visual review desktop + narrow | Outlet switcher disabled (see R-12) |
| 18 | POS screen | Web | P1 | Completed | `dashboard/pos/page.tsx`, `components/orders/*` | Browser: table → items → send → UPI+cash split → kitchen ready → close | No Playwright test yet (R-19) |
| 19 | Orders screen + drawer + refunds | Web | P1 | Completed | `dashboard/orders/page.tsx` | Browser review | — |
| 20 | Inventory screen | Web | P2 | Completed | `dashboard/inventory/page.tsx` | Browser: PO receipt updated stock and cost correctly | — |
| 21 | KDS realtime | Web | P1 | Completed | `dashboard/kds/page.tsx` | Browser | Item-level bump not built (R-8) |
| 22 | Receipt printing | Web | P1 | Completed | `lib/receipt.ts` | Manual | Browser print only |
| 23 | Dockerfile, compose, CI | DevOps | P1 | Completed (unverified) | `apps/api/Dockerfile`, `docker-compose.yml`, `.github/workflows/ci.yml` | Not executed: Docker daemon unavailable; CI not pushed | R-1 |
| 24 | Fix demo seed off-by-one | DB | P3 | Completed | `seed-marketing.ts` | Seed runs | — |
| 25 | Shift / cash drawer | POS | P1 | Not started | | | R-4 |
| 26 | Sales reports | Reports | P1 | Not started | | | R-5 |
| 27 | Migrate legacy pages to design system | Web | P1 | Not started | | | R-6 |
| 28 | httpOnly cookie sessions | Auth | P0 | Not started | | | R-3 |
| 29 | QFast identity: palette (paper/ink/ember/basil), Bricolage Grotesque + Instrument Sans, motion, ticket motif | Web | P1 | Completed | `tailwind.config.ts`, `globals.css`, `app/layout.tsx`, `components/ticket.tsx`, `docs/DESIGN_SYSTEM.md` | Type check, production build, visual review | — |
| 30 | Redesign: landing, auth, guest menu/ordering, guest queue ticket, order tracking, Overview | Web | P1 | Completed | `app/page.tsx`, `components/auth-shell.tsx`, `app/r/[slug]/**`, `app/dashboard/page.tsx` | Browser review at phone and desktop widths | Desktop review limited by pane width during this session |
| 31 | Consistency pass on remaining pages (weights, labels, gradients, emoji, dark heroes, dialogs as bottom sheets, toasts) | Web | P2 | Completed | 27 files via codemod + marketing pages | Type check, build | Layouts of Queue board, Menu editor, Tables, Reviews, Loyalty, Settings, Staff, Onboarding, Reports unchanged (restyled only) |

## Test results (this session)

- `npm test` (API unit): **45 passed, 0 failed** (28 pre-existing + 17 new).
- `npm run test:integration` against PostgreSQL 18: **18/18 passed**.
- `tsc --noEmit`: API and web clean.
- `nest build`: passes. `next build`: passes (POS 7.1 kB, Orders 5.6 kB, Inventory 7.8 kB route JS).
- No ESLint config exists in the repo; lint was not run.

## Handoff — what to do next

1. Push the branch and let CI run (R-1). If the integration job fails on GitHub, it is most likely the `prisma migrate reset` step needing `--force` permissions or Node version differences.
2. Before deploying, follow DEPLOYMENT.md §5 to baseline the production database. **Do not run `migrate deploy` against production without the baseline step**, or Prisma will try to re-create existing tables.
3. Existing dishes have `taxRate = 0`. Owners who charge GST must set it per dish in the menu editor (or run a one-off SQL update after confirming their rate).
4. Then R-4 (shifts) and R-5 (reports) — the two gaps a restaurant owner will notice first.
