# QFast — Architecture

Last updated: 2026-11-30.

## 1. Shape of the system

```
 Browser (staff dashboard, POS, KDS)        Browser (guest: QR menu, queue, order tracking)
          │  HTTPS + Bearer JWT                         │  HTTPS, capability ids (order / token)
          │  Socket.IO (auth.token)                     │  Socket.IO (order / queue rooms)
          ▼                                             ▼
 ┌───────────────────────────────────────────────────────────────────┐
 │ apps/web  — Next.js 14 (App Router), Tailwind, client components   │
 └───────────────────────────────────────────────────────────────────┘
          │
          ▼
 ┌───────────────────────────────────────────────────────────────────┐
 │ apps/api  — NestJS modular monolith, /api/v1                       │
 │  auth · access · audit · events (Socket.IO) · health               │
 │  business · menu · tables · orders (+ POS) · inventory             │
 │  queue · loyalty · reviews · analytics · entitlement               │
 └───────────────────────────────────────────────────────────────────┘
          │ Prisma (transactions, SELECT … FOR UPDATE)
          ▼
   PostgreSQL  (schema + migrations in packages/database/prisma)
```

One deployable API and one web app. No microservices, queues or caches: at the scale of a restaurant chain (hundreds of orders per outlet per day) a single PostgreSQL instance with row locks is the simplest correct design. Socket.IO runs in-process; scaling the API horizontally later requires the Socket.IO Redis adapter (documented as a known limit).

## 2. Repository layout

| Path | Purpose |
| --- | --- |
| `apps/api/src/modules/*` | One Nest module per domain. Controllers are thin; services hold logic. |
| `apps/api/src/modules/orders/bill.ts` | Pure bill engine (integer paise). Unit tested. |
| `apps/api/src/modules/orders/order-state.ts` | Order lifecycle rules. |
| `apps/api/src/modules/orders/pos.service.ts` | Staff POS: create, add, void, discount, tender, cancel, refund, move/merge, close. |
| `apps/api/src/modules/inventory/*` | Stock ledger, recipes, suppliers, purchase orders. `stock-math.ts` is pure. |
| `apps/api/src/modules/audit` | `AuditService.record(entry, tx)` — append-only audit rows. |
| `apps/api/src/modules/events` | Socket.IO gateway with authenticated staff rooms. |
| `apps/api/src/test/workflows.int.test.ts` | End-to-end API tests against PostgreSQL. |
| `apps/web/src/lib/session.tsx` | `api()` client with single-flight token refresh; `WorkspaceProvider`; role helpers. |
| `apps/web/src/lib/realtime.ts` | `useBusinessEvents()` socket hook with polling fallback. |
| `apps/web/src/components/ui/*` | Design-system primitives (Button, Field, Dialog, Table, Badge, …). |
| `apps/web/src/components/orders/*` | Shared order UI: payment, discount, reason prompts, totals, lines. |
| `packages/database/prisma` | Schema, migrations, seeds. |

## 3. Core rules (the invariants the code protects)

### Money
- Prices, tax, discounts and totals are computed on the server from the menu and the line snapshots. Client prices are ignored.
- The bill engine works in integer paise. Tax is per line at the rate **snapshotted on the line** (`OrderItem.taxRate`), on the line's share of any order discount.
- `recomputeTotals()` is the only writer of order money columns after creation; it rebuilds totals from live (non-voided) lines.
- A payment is a row. Confirmed rows (`PAID`, `PARTIALLY_REFUNDED`, `REFUNDED`) are never rewritten or deleted. One optional `PENDING` row represents "amount still due" and is re-aligned after every change.
- Cash may be over-tendered (change is recorded in `metadata`); card/UPI cannot exceed the amount due.
- A change that would make the total lower than what was already collected is refused; the bill must be closed and refunded instead.
- Refunds are rows against one payment, only on closed bills, capped at what remains refundable.
- No online payment gateway is integrated. `RAZORPAY_ONLINE` refunds are refused with an explicit message.

### Concurrency and idempotency
- Every POS mutation runs in a transaction that first locks the order (`SELECT … FOR UPDATE`). Dine-in creation locks the table row, so parallel orders on a free table produce one bill.
- Client-generated idempotency keys: order creation (`Order.idempotencyKey`), tenders (`Payment.idempotencyKey`), refunds (`Refund.idempotencyKey`), stock adjustments and sale deductions (`StockMovement.idempotencyKey`). Replays return the original result.
- Inventory locks item rows in sorted id order to avoid deadlocks.

### Order lifecycle
`PENDING ⇄ ACCEPTED ⇄ PREPARING ⇄ READY` (kitchen may move back and forth) → `COMPLETED` only by closing a fully paid bill whose kitchen work is done; → `CANCELLED` only through the cancel flow with a reason; `REJECTED` only from `PENDING` with no payments. Terminal states are final.

### Inventory
- `StockMovement` is an append-only ledger; `InventoryItem.currentStock` is a cached balance updated in the same transaction as its movement, with `balanceAfter` stored on every row.
- Sales deduct recipe quantities when a bill is **completed**, inside the completion transaction, keyed per (order, ingredient). Cancelled orders never deducted, so nothing needs reversing.
- Stock may go negative (a sale happened before its purchase was recorded); the UI flags it.
- Receiving a purchase order posts `PURCHASE` movements and updates weighted-average cost; negative on-hand contributes no value to the average.
- Quantities are stored in each item's base unit; recipes use the same unit. There is no automatic unit conversion (documented limitation).

### Authorization
- Every staff endpoint resolves the target's business and calls `AccessService.requireStaff(user, business, roles)`. Hiding UI is cosmetic only.
- Role groups (`access.rules.ts`): `manager` (owner, manager), `cashier` (+ cashier: payments, discounts, voids, cancel), `floor` (+ waiter: create orders, move tables), `kitchen`, `stockView`.
- Refunds, menu, tables, inventory changes, recipes and purchasing are manager-only.
- Tenant isolation is enforced by resolving every id to its business before the role check (tested).

### Realtime
- Staff sockets present the access token in the handshake; `join:business` checks staff membership before joining `business_<id>`.
- Guests join `order_<id>` / `queue_<id>` by capability id; payloads are stripped of names, phones and notes.
- Events mean "refetch"; clients also fall back to slow polling when disconnected.

### Audit
Discounts, voids, payments, cancellations, refunds, table moves/merges, recipe changes and stock adjustments write `AuditLog` rows in the same transaction. The order drawer shows the trail.

## 4. Security posture

- CORS allow-list (`FRONTEND_URL` + `CORS_ORIGINS`; private-LAN origins only outside production). Preflight cached 10 minutes.
- Global rate limit (default 600/min/IP) plus strict limits on login (10/min), register (5/min), refresh (30/min). `trust proxy` on so limits see the real client IP behind a load balancer.
- Helmet headers, validation with whitelist + forbidNonWhitelisted on every DTO.
- Swagger disabled in production unless `ENABLE_API_DOCS=true`.
- Guest order view masks the phone number.
- Remaining: access tokens live in `localStorage` (see production readiness report).

## 5. Data model additions (migration `20261130000000_pos_payments_inventory`)

`Order`: `serviceType`, `discountKind/Value/Reason`, `cancelReason/cancelledAt`, `createdByUserId`, `deliveryAddress`, `guestCount`, index `(tableId,status)`.
`OrderItem`: `taxRate`, `voidedAt/voidReason/voidedBy`.
`Payment`: `receivedBy`, indexes `(orderId)`, `(businessId,paidAt)`. `Refund`: `createdBy`, unique `idempotencyKey`.
`MenuItem.isArchived`. New: `InventoryItem`, `StockMovement`, `RecipeLine`, `Supplier`, `PurchaseOrder`, `PurchaseOrderLine`. Enum `OrderSource.POS`.

## 6. Known architectural limits

- Single API instance assumed for Socket.IO (add `@socket.io/redis-adapter` before scaling out).
- Multi-outlet: `BusinessBranch` exists but orders, stock and menus are scoped to the business, not the branch. The backend already isolates businesses correctly, so one business per outlet works with separate logins. The web `WorkspaceProvider` can hold several businesses, but the switcher is deliberately disabled until every page reads the workspace context (older pages still use the first business). Branch scoping and the switcher are roadmap item R-12.
- Images are stored in PostgreSQL (`MediaAsset.data`). Move to object storage before large catalogs.
