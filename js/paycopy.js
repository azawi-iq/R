/* «نسخ» on each payment (order page): ready English text to send to the shipping company / factory.
   Display only — never changes data or money. Example:
        Zohair no.136          (first line by account: كوانزو → "Rasool no.N", ايو → "Zohair no.N", N = the order number)
        Last payment 11,709¥
        24 carton
        12/14            (paid date, or due date if not paid yet; month/day)
   Wording: First/Second… payment, "Last payment" when nothing is left after it, "Full payment" if it is the only one.
   Cartons line only on the last payment (from the order's «عدد الكراتين»). */
const EN_ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
const enNum = n => (+n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
const enCur = c => ({ CNY: '¥', USD: '$', IQD: ' IQD' })[c || 'CNY'] || ' ' + c;
const enAmt = (n, c) => (c === 'USD' ? '$' + enNum(n) : enNum(n) + enCur(c));
const enDate = iso => (iso ? +iso.slice(5, 7) + '/' + +iso.slice(8, 10) : ''); // month/day, like 12/14
const orderNum = ref => {
  const m = String(ref || '').match(/(\d+)\s*$/);
  return m ? m[1] : '';
};
/* first line per account (edit here to change it) */
const COPY_HEAD = { main: n => 'Rasool no.' + n, yiwu: n => 'Zohair no.' + n };
function copyHead(o) {
  const n = orderNum(o.ref),
    f = COPY_HEAD[o.companyId || 'main'];
  return f && n ? f(n) : (factoryName(o.factoryId) + ' ' + (o.ref || '')).trim(); // other accounts / no number
}

/* text for one payment of an order (x = one row of payPlan(o)) */
function payCopyText(o, x) {
  const p = x.p,
    pw = payWithExtras(p, o.currency),
    last = x.after <= 0.001;
  const name =
    x.n === 1 && last ? 'Full payment' : last ? 'Last payment' : (EN_ORD[x.n - 1] || 'Payment ' + x.n) + ' payment';
  const lines = [copyHead(o), name + ' ' + enAmt(pw.total, o.currency)];
  if (last && +o.cartons > 0) lines.push(Math.round(+o.cartons) + ' carton');
  const d = enDate(p.paid ? p.paidDate : p.dueDate);
  if (d) lines.push(d);
  return lines.join('\n');
}
function copyPayment(id) {
  const p = byId('payments', id),
    o = p && byId('orders', p.orderId);
  if (!o) return;
  const x = payPlan(o).find(r => r.p.id === id);
  if (x) copyText(payCopyText(o, x));
}
function copyText(s) {
  const done = () => toast('تم النسخ');
  const old = () => {
    const t = document.createElement('textarea');
    t.value = s;
    t.setAttribute('readonly', '');
    t.style.cssText = 'position:fixed;top:0;opacity:0';
    document.body.appendChild(t);
    t.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {}
    t.remove();
    ok ? done() : toast('ما كدرت أنسخ', 'bad');
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(s).then(done, old);
  else old();
}
