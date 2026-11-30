# QFast Design System

QFast is about one thing people feel physically: waiting. The identity borrows from the objects of that moment — a paper token, a printed bill, a kitchen ticket — rather than from dashboard templates.

## Principles

1. **The product's own objects lead.** The queue token is drawn as a ticket (notched tear line, big numerals). Bills look like bills. No decorative gradients, blobs or glass.
2. **One accent, used for intent.** Ember marks the primary action and the current state. Everything else is ink on paper.
3. **Calm type, loud numbers.** Sentence-case labels in Instrument Sans; numbers that matter (tokens, totals, today's sales) in Bricolage Grotesque.
4. **Dividers before boxes.** Lists and menus use rules between rows. Panels are used when content needs a boundary, not by default.
5. **Thumb first for guests, density for staff.** Guest screens are single-column with bottom sheets; staff screens are dense and keyboard-friendly.

## Tokens

Defined in `apps/web/src/app/globals.css` (CSS variables) and `apps/web/tailwind.config.ts`.

| Role | Token / class | Value |
| --- | --- | --- |
| Page background (paper) | `bg-ink-50`, `--bg` | `#FAF7F2` |
| Surface | `bg-white`, `--surface` | `#FFFFFF` |
| Lines | `border-ink-200`, `--line` | `#E7E0D5` |
| Text | `text-ink-900` / `600` / `500` | `#1D1915` / `#5C534A` / `#7C7266` |
| Accent (ember) | `bg-ember-600`, `--accent` | `#D4461A` (500 `#EA5A24`) |
| Ready / paid (basil) | `basil-600` | `#236A45` |
| Warning (marigold) | `marigold-*` | `#F2B33D` family |
| Danger | `red-*` | Tailwind red |

Older classes are mapped, so existing pages follow automatically: `gray/neutral/slate/stone/zinc → ink`, `orange/brand → ember`, `green/emerald → basil`, `amber/yellow → marigold`.

**Type.** `font-sans` = Instrument Sans (UI). `font-display` = Bricolage Grotesque (h1 by default, token numbers, totals, section titles). Weights are capped: `font-black` renders at 700. Labels are sentence case, `text-xs`/`text-sm`, never tiny uppercase except on the ticket.

**Radius.** 8px controls (`rounded-control`/`rounded-lg`), 12px panels (`rounded-panel`/`rounded-2xl`), 16px sheets (`rounded-3xl`).

**Elevation.** `shadow-panel` (hairline), `shadow-lift` (ticket, guest cards), `shadow-overlay` (dialogs). Shadows are warm-tinted, never coloured.

**Motion.** `animate-rise-in` (content), `animate-pop-in` (dialogs), `animate-slide-up` (sheets, order bar), `animate-slide-in-right` (drawers), `animate-tick` (quantity change), `animate-pulse-ring` (the current step / "you're called"), `.press` (tap feedback). All motion is disabled under `prefers-reduced-motion`.

## Components

| Component | File | Notes |
| --- | --- | --- |
| Button, Input, Select, Textarea, Field, Badge, Panel, PanelHeader, PageHeader, Segmented, Stat, Skeleton, Empty, ErrorNotice, Table (`T.*`) | `components/ui/primitives.tsx` | Field wires label, hint and error for screen readers |
| Dialog / drawer | `components/ui/dialog.tsx` | Bottom sheet on phones, centred dialog on larger screens; focus trap, Escape, focus restore |
| Toast | `components/ui/toast.tsx` | Ink notices, bottom-centre on phones |
| Ticket | `components/ticket.tsx` | The queue token; server-safe |
| Order actions | `components/orders/order-actions.tsx` | Payment, discount, reason prompts, totals, lines |
| Legacy helpers | `.ui-field`, `.ui-btn-primary`, `.ui-label`, `.ui-title` in `globals.css` | Restyled to the system for older pages |

## Icons

Lucide only, 16px in controls and lists, 20px in headers, `aria-hidden` when next to text. No emoji in the interface. The Indian veg/non-veg mark is drawn as the standard square-and-dot, not an emoji.

## Screen status

Redesigned around the system: landing, auth (login/register shell), guest menu and ordering, guest queue ticket, guest order tracking, dashboard shell, Overview, POS, Orders, Inventory.
Restyled through tokens and the codemod (palette, weights, labels, radii; layouts unchanged): Queue board, Menu editor, Tables, Kitchen display, Reviews, Loyalty, Settings, Staff, Plan, Onboarding, Reports, Bills, marketing sub-pages, public loyalty pages.
