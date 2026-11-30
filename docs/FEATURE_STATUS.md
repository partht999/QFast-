# QFast — Feature Status

Updated 2026-11-30. **Verified** = covered by an automated test that exercises the real API and database, or driven end-to-end in the browser during this work. **Works** = implemented and manually checked. **Partial** = usable with stated gaps. **Not built** = nothing yet.

## Point of sale & orders

| Feature | Status | Evidence / notes |
| --- | --- | --- |
| Staff order entry: dine-in, takeaway, delivery | Verified | `/dashboard/pos`; integration test "dine-in"; browser walkthrough |
| Table selection with live occupancy | Verified | POS table picker (`GET /pos/:id/floor`) |
| One running bill per table; second order joins it | Verified | Concurrency test: 5 parallel orders → 1 bill |
| Add items to an open bill | Verified | |
| Variants and add-ons with server pricing | Works | Modifier dialog; prices recomputed server-side |
| Item notes for the kitchen | Works | Shown on KDS |
| Void item with reason | Verified | Cashier/manager only; recomputes tax; audit row |
| Order discount (percent / flat) with reason | Verified | Tax recalculated on discounted amount |
| Split payment across cash / UPI / card | Verified | Multiple tenders; cash change; card/UPI cannot exceed due |
| Duplicate-tender protection | Verified | Idempotency key + row lock; 6 parallel tenders → 1 recorded |
| Close bill (paid + kitchen done) | Verified | Deducts recipe stock exactly once |
| Cancel order with reason | Verified | Reports refund due when money was collected |
| Counter refunds (partial / full) | Verified | Manager only; capped; idempotent |
| Table transfer and bill merge | Verified | |
| Order history with filters, search, pagination | Works | `/dashboard/orders` |
| Order detail with payments, refunds, audit trail | Works | Order drawer |
| Receipt print / duplicate reprint (80 mm) | Works | Browser print; no direct ESC/POS printer driver |
| Coupons / offer codes applied to orders | Not built | `Offer`/`Coupon` models exist; manual discount covers the need today |
| Service charge | Not built | |
| Hold / scheduled orders | Not built | |
| Split bill by item or by seat | Not built | Split *payment* is supported |
| Online payments (Razorpay) | Not built | No gateway integration. UI never claims online payment |

## Kitchen

| Feature | Status | Notes |
| --- | --- | --- |
| KDS columns (new / cooking / ready), timers, recall | Works | Existing screen |
| Realtime updates | Verified | Authenticated socket; 5 s fallback poll if disconnected |
| Lifecycle guard (no complete/cancel from kitchen, terminal states final) | Verified | |
| Voided lines removed from the ticket | Works | |
| Item-level bump, stations, routing | Not built | `OrderItem.status` exists; UI is ticket-level |

## Menu

| Feature | Status | Notes |
| --- | --- | --- |
| Categories, dishes, variants, add-ons, photos, veg flag, availability | Works | Existing editor |
| Per-dish GST rate | Works | **Was missing**: every bill had 0% tax. Field added |
| Archive instead of delete for sold dishes | Verified | Old bills keep resolving the dish |
| Modifier groups with min/max | Not built | Add-ons have a `maxSelect` per add-on only |
| Scheduled availability, menu import/export, outlet pricing | Not built | |

## Inventory

| Feature | Status | Notes |
| --- | --- | --- |
| Ingredients with unit, category, reorder level, cost | Verified | |
| Append-only stock ledger with balance on every row | Verified | |
| Wastage, corrections, physical counts (posts the difference) | Verified | Reason required; audited |
| Recipes per dish with cost and food-cost % | Verified | |
| Automatic deduction on sale completion | Verified | Exactly once per order |
| Low-stock and negative-stock flags | Works | Dashboard tiles + filter |
| Suppliers | Works | |
| Purchase orders: draft → ordered → received / cancelled | Verified | Weighted-average cost; double receipt blocked |
| Usage report (consumed / wasted / purchased) | Works (API) | `GET /inventory/:id/usage`; no screen yet |
| Unit conversion, batches/expiry, inter-outlet transfer | Not built | |

## Tables, queue, guests

| Feature | Status | Notes |
| --- | --- | --- |
| Table CRUD + QR codes | Works | Existing; now manager-only for changes |
| Floor status (free / occupied / served) | Works | POS picker |
| Visual floor plan editor, sections, reservations | Not built | `Reservation` model has no API |
| Live queue / waitlist | Works | Existing, unchanged |
| Guest QR ordering and live tracking | Works | Existing; phone now masked |
| Loyalty, feedback, Google review prompt | Works | Existing, unchanged |
| Customer list / CRM screen | Not built | Customer rows and stats exist |

## Reports

| Feature | Status | Notes |
| --- | --- | --- |
| Queue and order analytics with CSV/PDF export | Works | Existing |
| Sales by item / category / payment method / staff | Not built | Data is now recorded (method, `receivedBy`, `createdByUserId`) |
| Discounts, voids, refunds report | Partial | Audit log has every event; no report screen |

## Platform

| Feature | Status | Notes |
| --- | --- | --- |
| Backend authorization on every staff route | Verified | Isolation + role tests |
| CORS allow-list, rate limits, Swagger off in prod | Verified | Unit + integration tests |
| Health endpoint | Verified | `/api/v1/health`, `/api/v1/health/live` |
| Prisma migrations | Verified | CI applies from empty and checks drift |
| Dockerfile, compose, CI workflow | Written, not run here | Docker daemon was unavailable during this work |
| Staff deactivate / role change, shifts, attendance | Not built | |
| Branch-scoped multi-outlet | Not built | Backend isolates businesses; outlet switcher disabled until all pages use the workspace context |
| Password reset | Not built | |
