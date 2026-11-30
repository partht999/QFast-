# QFast — Production Readiness Report

Assessment date: 2026-11-30.

## Verdict

**Not yet ready to replace an established POS at a busy restaurant. Ready for a supervised pilot** at one or two single-outlet restaurants that take payment at the counter (cash, card terminal, UPI QR) and print receipts from a browser.

The core of a POS is now real and tested: server-priced orders, voids, discounts, split tenders, cancellations, refunds, table moves, kitchen flow and recipe-based stock deduction, with row locking, idempotency and an audit trail. What is missing is the layer an owner relies on to trust the cash drawer and run the business: shift close-out, sales reports, staff management, and a proven deployment.

## Checklist

| Area | Ready? | Notes |
| --- | --- | --- |
| Order → kitchen → payment → close works end to end | Yes | Integration tests + browser walkthrough |
| Money computed server-side, no float drift | Yes | Integer-paise engine, 12 unit tests |
| Duplicate payments / double stock deduction prevented | Yes | Locks + idempotency; concurrency tests |
| Authorization enforced on the backend, tenants isolated | Yes | Role and isolation tests |
| Audit trail for sensitive actions | Yes | No dedicated screen; visible per order |
| Rate limiting, CORS, headers | Yes | Limits are per API instance |
| Migrations | Yes, after one-time baseline | DEPLOYMENT §5 |
| Health checks, graceful shutdown | Yes | |
| CI | Written, **not yet run** | R-1 |
| Docker image | Written, **not yet built** | Docker unavailable during this work |
| Backups | Documented, provider-dependent | Restore not rehearsed |
| Error tracking / structured logs | No | R-18 |
| Session storage | **Risk** | Tokens in `localStorage` (R-3) |
| Cash drawer / shift close-out | **No** | R-4 — highest business gap |
| Sales reports by item, method, staff | **No** | R-5 |
| Staff deactivation / role change | **No** | R-7 |
| GST invoice numbering (sequential per FY) | **No** | Receipts use the bill id. Check your GST obligations before issuing tax invoices |
| Online payments | **No** | Not integrated; nothing claims otherwise |
| Multi-outlet | Partial | One business per outlet works; no consolidated view |
| Consistent design across all pages | Partial | POS, Orders, Inventory and the shell use the new system; older pages do not (R-6) |

## Security review summary

Fixed: wildcard CORS with credentials; no login throttling; public guest phone exposure; waiter table control; unauthenticated (and therefore disabled) realtime; Swagger exposed in production; menu FK 500.
Open: `localStorage` tokens (R-3); rate limit is in-memory per instance; no CSP tuned for the app; images in the database have a 2 MB request cap but no content scanning beyond MIME check.
Housekeeping: `qfast.zip` (a source archive) and `README.mdgit` are committed and should be removed; `.env` on the development machine contains a production database URL — keep it off shared machines and rotate if exposed.

## Performance notes

- New indexes: `Order(tableId,status)`, `Payment(orderId)`, `Payment(businessId,paidAt)`, `StockMovement(businessId,createdAt)`, `StockMovement(inventoryItemId,createdAt)`.
- Order history and stock ledger use cursor pagination.
- The KDS, POS, Orders and Inventory screens refetch on socket events and only poll while the socket is down (the KDS previously polled every 3 s). Older screens (Queue, Bills, Overview) still poll. CORS preflights are cached for 10 minutes.
- No load test was run.

## Blocked by external integrations

| Capability | Dependency |
| --- | --- |
| Online payments and online refunds | Razorpay account, keys and webhook endpoint |
| SMS / WhatsApp notifications | Provider accounts and DLT registration |
| Direct thermal printing | Local print agent or printer SDK |
| Swiggy / Zomato live orders | Partner API access (a signed-webhook endpoint exists, but no live connection) |
