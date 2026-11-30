# QFast — Implementation Roadmap

Priorities: **P0** security, data integrity, breaking defects. **P1** core restaurant workflows and critical UX. **P2** major features. **P3** polish and secondary features. Status is tracked in `IMPLEMENTATION_PROGRESS.md`.

## Done in phase 1 (2026-11-30)

P0: CORS allow-list · global + auth rate limits · authenticated realtime · migration baseline · menu-item archive (FK 500) · masked guest phone · table edits manager-only · order lifecycle guard · health checks.
P1: staff POS (dine-in / takeaway / delivery) · split tender · void · discount · cancel · refund · table move/merge · order history + drawer with audit trail · per-dish GST · realtime KDS · receipt printing.
P2: inventory ledger, recipes, suppliers, purchase orders, weighted-average cost, counts and wastage.
Platform: design tokens + primitives, new app shell, 18 API workflow tests + 17 new unit tests, Dockerfile, compose, CI.

## Next — in order

| ID | Pri | Item | Why it matters | Notes |
| --- | --- | --- | --- | --- |
| R-1 | P0 | Run CI on GitHub and fix anything environment-specific | Nothing is "done" until CI is green on a clean runner | Workflow is written; never executed |
| R-2 | P0 | Baseline the production database (`migrate resolve --applied 0_init`), then deploy migrations | Production was built with `db push` | Steps in DEPLOYMENT.md §5. Verify drift first |
| R-3 | P0 | Move tokens from `localStorage` to httpOnly, `SameSite=Lax` cookies + CSRF header | XSS would expose sessions | Touches auth controller and `lib/session.tsx` |
| R-4 | P1 | Shift & cash drawer: open with float, cash in/out, close with counted cash vs expected | Cashier accountability; the most-asked POS control | `Payment.receivedBy` already recorded |
| R-5 | P1 | Sales reports: item, category, payment method, staff, discounts/voids/refunds, net sales | Owners judge the product by reports | All inputs now recorded |
| R-6 | P1 | Migrate remaining pages to the design system and `useWorkspace` (Overview, Menu, Tables, Queue, Staff, Settings, Bills → Orders) | Visual consistency; removes duplicated auth/fetch code | Bills page can then be retired |
| R-7 | P1 | Staff management: deactivate, change role, reset password; owner protection | Staff turnover is constant in restaurants | |
| R-8 | P1 | KDS item-level bump and stations | Multi-station kitchens | `OrderItem.status` exists |
| R-9 | P2 | Modifier groups (min/max, required), combos | Correct pricing for real menus | Replace flat add-ons with groups |
| R-10 | P2 | Coupons from `Offer/Coupon` applied at POS with redemption limits | Marketing | Models exist |
| R-11 | P2 | Service charge (configurable, taxable flag) | Common in dine-in | Bill engine extension |
| R-12 | P2 | Branch scoping (orders, stock, tables, menu prices per branch) + outlet switcher + consolidated reports | Chains | Largest schema change; needs design review |
| R-13 | P2 | Online payments via Razorpay with webhook-verified status | Required for online takeaway | Clean boundary: `Payment.method = RAZORPAY_ONLINE` is reserved and refused today |
| R-14 | P2 | Reservations API + calendar | Model exists | |
| R-15 | P2 | Customer list / CRM screen | Data exists | Respect consent records |
| R-16 | P3 | Unit conversion (kg↔g), batches and expiry, inter-outlet transfers | Inventory depth | |
| R-17 | P3 | ESC/POS printer integration (LAN / Bluetooth bridge) | Faster than browser print | Needs a local agent |
| R-18 | P3 | Socket.IO Redis adapter, object storage for images, structured JSON logs + error tracking (Sentry) | Horizontal scale and diagnostics | |
| R-19 | P3 | Playwright browser tests for POS and Orders | UI regression safety | API layer is already covered |
