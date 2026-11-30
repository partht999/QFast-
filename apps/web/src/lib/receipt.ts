import { lineName } from './order-line';
import { METHOD_LABEL, SERVICE_LABEL, money, shortId } from './format';
import type { OrderDetail } from '@/components/orders/order-actions';

function esc(value: unknown) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/**
 * Print an 80 mm thermal-style receipt through a hidden iframe, so the receipt
 * has its own page size and never inherits the dashboard's print rules.
 * `copy` marks reprints as DUPLICATE, as most tax rules expect.
 */
export function printReceipt(order: OrderDetail, business: { name: string; currencyCode?: string; address?: string | null; gstin?: string | null }, copy: 'original' | 'duplicate' = 'original') {
  const currency = business.currencyCode || 'INR';
  const lines = order.items
    .filter((item) => !item.voidedAt)
    .map(
      (item) => `<tr><td>${item.quantity}× ${esc(lineName(item.menuItem?.name, item.addons))}</td><td class="r">${esc(money(item.totalPrice, currency))}</td></tr>`,
    )
    .join('');
  const payments = order.payments
    .filter((p) => p.status !== 'PENDING' && p.status !== 'FAILED')
    .map((p) => `<tr><td>${esc(METHOD_LABEL[p.method] || p.method)}</td><td class="r">${esc(money(p.amount, currency))}</td></tr>`)
    .join('');
  const where = order.table?.name ? `Table ${esc(order.table.name)}` : esc(SERVICE_LABEL[order.serviceType] || order.serviceType);
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${esc(shortId(order.id))}</title>
<style>
@page { size: 80mm auto; margin: 4mm; }
body { font: 12px/1.4 ui-monospace, Menlo, Consolas, monospace; color: #000; margin: 0; }
h1 { font-size: 14px; text-align: center; margin: 0 0 2px; }
.c { text-align: center; } .r { text-align: right; white-space: nowrap; }
table { width: 100%; border-collapse: collapse; } td { padding: 1px 0; vertical-align: top; }
hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
.b { font-weight: 700; font-size: 13px; }
</style></head><body>
<h1>${esc(business.name)}</h1>
${business.address ? `<div class="c">${esc(business.address)}</div>` : ''}
${business.gstin ? `<div class="c">GSTIN ${esc(business.gstin)}</div>` : ''}
${copy === 'duplicate' ? '<div class="c b">DUPLICATE</div>' : ''}
<hr>
<div>Bill #${esc(shortId(order.id))} · ${where}</div>
<div>${esc(new Date(order.createdAt).toLocaleString('en-IN'))}</div>
${order.customerName ? `<div>${esc(order.customerName)}</div>` : ''}
<hr>
<table>${lines}</table>
<hr>
<table>
<tr><td>Subtotal</td><td class="r">${esc(money(order.subtotal, currency))}</td></tr>
${Number(order.discountAmount) > 0 ? `<tr><td>Discount</td><td class="r">-${esc(money(order.discountAmount, currency))}</td></tr>` : ''}
<tr><td>Tax</td><td class="r">${esc(money(order.taxAmount, currency))}</td></tr>
${Number(order.tipAmount) > 0 ? `<tr><td>Tip</td><td class="r">${esc(money(order.tipAmount, currency))}</td></tr>` : ''}
<tr class="b"><td>Total</td><td class="r">${esc(money(order.totalAmount, currency))}</td></tr>
</table>
${payments ? `<hr><table>${payments}</table>` : ''}
${order.status === 'CANCELLED' ? '<hr><div class="c b">CANCELLED</div>' : ''}
<hr><div class="c">Thank you</div>
</body></html>`;

  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) return;
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 1000);
  }, 50);
}
