# QFast — Product Audit

Audit date: 2026-11-30. Baseline commit: `a1d66f1`. This document describes what the code **actually does** at that commit, verified by reading the source, running the API and web app against a local PostgreSQL database, and running the existing tests and builds. A UI existing for something does not mean the feature exists; each claim below was traced to the backend.

## 1. What QFast is today

QFast began as a **QR queue and guest self-ordering product** for service businesses (restaurants, cafés, clinics, salons, service centres), not as a restaurant POS. Its strongest, most complete parts are:

- The live waitlist (queue tokens, call/skip/seat/no-show, remote join, arrival deadlines).
- Guest QR ordering (table QR and takeaway link) with server-side pricing.
- A simple bill-collection flow (kitchen marks served → counter marks paid → bill closed).
- Loyalty (points or stamps), private feedback, a Google review prompt and queue analytics.

It is **not yet a restaurant POS**. There was no way for staff to ring up an order, no discounts, no voids, no cancellation with reasons, no split tender, no refunds, no inventory and no table transfer.

## 2. Stack (verified)

| Layer | Technology | Notes |
| --- | --- | --- |
| Monorepo | npm workspaces | `apps/api`, `apps/web`, `packages/database`, `packages/shared`, `packages/ui` |
| API | NestJS 10, Express, class-validator, Swagger at `/api/docs` | Modular monolith, global prefix `/api/v1` |
| DB | PostgreSQL + Prisma 5 | 55 models. **No migration history** — schema applied with `prisma db push` |
| Auth | Passport local + JWT (15 min access), rotating hashed refresh tokens (7 d) | Tokens stored in `localStorage` |
| Realtime | Socket.IO gateway | **Every room join is rejected**, so nothing is ever delivered. All screens poll (3–8 s) |
| Web | Next.js 14 App Router, Tailwind 3, lucide icons, recharts | All dashboard pages are client components that fetch directly |
| Tests | Custom `ts-node` scripts with `node:assert` | 15+ pure-function tests; **no database or API tests** |
| Deploy | Netlify (web), Render (API + Postgres) per config | No Dockerfile, no CI, no health endpoint |

`packages/ui` is a stub (5 components) that the web app does not import.

## 3. Roles and authorization

Roles: `SUPER_ADMIN, OWNER, MANAGER, CASHIER, KITCHEN_STAFF, WAITER`. Authorization **is enforced on the backend**: every staff endpoint calls `AccessService.requireStaff/requireOrder/...`, which checks that the user has an active `Staff` row for that business and an allowed role. This is the right pattern and it was kept.

Gaps found:

- Waiters and cashiers could create and deactivate tables (`STAFF_ROLES.floor`).
- No way to deactivate a staff member or change their role except re-adding them.
- `StaffPermission` exists in the schema but is never read.
- The frontend assumes `businesses[0]` everywhere; a user on two businesses cannot switch.

## 4. Feature inventory (truth table)

Legend: **Works** = end-to-end verified in code. **Partial** = exists with real gaps. **UI only / schema only** = no working backend. **Missing** = nothing.

| Area | Status | Notes |
| --- | --- | --- |
| Owner sign-up / login / refresh / logout | Works | bcrypt-12, refresh rotation. No rate limit on login. No password reset |
| Business onboarding, settings, logo upload | Works | Images stored as bytes in Postgres (`MediaAsset`) |
| Staff accounts | Partial | Create only. No deactivate, no role change UI, no shifts/attendance |
| Queue / waitlist | Works | Locked daily token allocation, per-phone de-dupe, tested |
| Reservations | Schema only | `Reservation` model exists, no API |
| Menu: categories, items, variants, add-ons | Partial | CRUD works. **Deleting an item with order history fails with a 500** (FK). No modifier-group min/max, no scheduling, no import/export |
| Guest table-QR ordering | Works | Server prices lines from the DB; one open bill per table under a row lock |
| Guest takeaway ordering | Works | Appends to the guest's open takeaway bill |
| **Staff POS order entry** | Missing | No endpoint for staff to create orders |
| KDS | Partial | Ticket-level status columns; polling every 3 s; no item-level status, no stations |
| Bills / payment collection | Partial | One "obligation" payment row per order, marked paid in one go. **No split tender, no partial payment, no change calculation** |
| Discounts / coupons | Schema only | `Offer`, `Coupon` models; nothing applies them to orders |
| Void item / cancel order with reason | Missing | Kitchen could set status `CANCELLED` with no reason or audit entry |
| Refunds | Schema only | `Refund` model, never written |
| Online payments (Razorpay) | Missing | Env placeholders only. The UI does not claim it is live |
| Tables | Partial | CRUD + QR. No floors/sections, no status (cleaning/reserved), no transfer/merge |
| Inventory, recipes, suppliers, purchase orders | Missing | Not in schema |
| Customers / CRM | Partial | Customer + per-business stats, consent records. No customer list screen |
| Loyalty | Works | Points or stamps, rewards, idempotent awards on completion |
| Reviews & feedback | Works | Feedback inbox, Google review link (no gating) |
| Analytics | Works for queue + orders | Computed from real rows. No item/category sales, no payment-method mix, no discounts/refunds |
| Multi-outlet | Schema only | `BusinessBranch` exists; every order is written to `branches[0]`; no branch switching |
| Audit log | Schema only | `AuditLog` model; nothing writes to it |
| Notifications (push/SMS/WhatsApp) | Missing | Staff "help" alerts are stored as `Notification` rows and polled |
| Subscriptions / plan entitlements | Works | Data-driven plan features, 30-day trial, lapse handling |

## 5. Security findings

| # | Severity | Finding | Status after this work |
| --- | --- | --- | --- |
| S1 | High | CORS reflects **any** `Origin` with `credentials: true`, in a hand-written middleware and in `enableCors` | Fixed: allow-list from `CORS_ORIGINS` / `FRONTEND_URL` |
| S2 | High | No rate limit on `/auth/login` or `/auth/register` (`ThrottlerGuard` was only on 4 public routes) | Fixed: global guard + strict auth limits |
| S3 | Medium | Public order endpoint returns the guest's full phone number to anyone holding the order id | Fixed: masked in the public response |
| S4 | Medium | Waiters/cashiers could create and deactivate tables | Fixed: managers only |
| S5 | Medium | Socket gateway `cors: '*'`; no handshake authentication | Fixed: JWT-authenticated staff rooms, guest order rooms |
| S6 | Medium | `.env` contains a production database URL (`EXTERNAL_DATABASE_URL`) and a local tunnel URL. `.env` is git-ignored (not committed) — verified | Documented; rotate if this machine is shared |
| S7 | Low | `qfast.zip` (350 KB source archive) and `README.mdgit` (UTF-16 shell notes) are committed | Documented for cleanup |
| S8 | Low | Swagger docs are public in production | Fixed: disabled when `NODE_ENV=production` unless `ENABLE_API_DOCS=true` |
| S9 | Info | Access tokens in `localStorage` (XSS-exposed). Mitigated by React escaping and no `dangerouslySetInnerHTML` in dashboard code | Open — move to httpOnly cookie in a later phase |

No SQL injection risk found: raw SQL uses Prisma tagged templates only.

## 6. Data-integrity findings

| # | Finding | Status |
| --- | --- | --- |
| D1 | No migration history; production schema drift is invisible | Fixed: `0_init` baseline + forward migrations |
| D2 | Menu item hard delete breaks on FK and would destroy sales history if it cascaded | Fixed: archive when referenced |
| D3 | Money is computed with JS floats + rounding helper. Acceptable at current scale but fragile for discounts and splits | New bill engine works in integer paise |
| D4 | Order totals were updated incrementally from the previous totals; there was no way to recompute after a change | New engine recomputes from line snapshots |
| D5 | Order item tax rate is not snapshotted (re-read from the menu) | Fixed: `OrderItem.taxRate` snapshot |
| D6 | Status transitions were unrestricted (`PATCH /status` accepted any status, e.g. COMPLETED→PENDING was blocked only for COMPLETED) | Fixed: explicit transition table |

## 7. UX findings

- The visual language (warm orange accent on stone neutrals, Inter) is coherent but not systematized: colors and radii are repeated as raw Tailwind classes in every page; `packages/ui` is unused.
- The overview page leads with a large dark hero card for the entrance QR — decorative for a daily-use operations screen.
- Every page re-implements token refresh and `businesses[0]` lookup.
- Navigation has no place for POS, orders history or inventory, because those did not exist.
- KDS is good on a large screen (dark, high contrast) but has no item-level bump.

## 8. What works and must not be broken

Queue token allocation, guest QR ordering, the one-open-bill-per-table rule, payment-ledger reconciliation (confirmed payments are never rewritten), loyalty award idempotency, feedback rules and plan entitlements. All existing tests continue to pass after this work.
