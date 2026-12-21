/* Two display-only helpers (they never change data or money):
   1) "نسخ" on each payment: ready English text to send to the shipping company / factory, e.g.
        Zohair no.136
        Last payment 11,709¥
        24 carton
        12/14
   2) Reminder for orders that have no paid first payment yet (badge on the order + home alert after NOFIRST_DAYS). */
const NOFIRST_DAYS = 3;
const EN_ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
const enNum = n => (+n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
const enCur = c => ({ CNY: '¥', USD: '$', IQD: ' IQD' })[c || 'CNY'] || ' ' + c;
const enAmt = (n, c) => (c === 'USD' ? '$' + enNum(n) : enNum(n) + enCur(c));
const enDate = iso => (iso ? +iso.slice(5, 7) + '/' + +iso.slice(8, 10) : ''); // month/day, like 12/14
const orderNo = ref => {
  const m = String(ref || '').match(/(\d+)\s*$/);
  return m ? 'no.' + m[1] : String(ref || '');
};

/* text for one payment of an order (x = one row of payPlan(o)) */
function payCopyText(o, x) {
  const p = x.p,
    pw = payWithExtras(p, o.currency),
    last = x.after <= 0.001;
  const name = x.n === 1 && last ? 'Full payment' : last ? 'Last payment' : (EN_ORD[x.n - 1] || 'Payment ' + x.n) + ' payment';
  const lines = [(factoryName(o.factoryId) + ' ' + orderNo(o.ref)).trim(), name + ' ' + enAmt(pw.total, o.currency)];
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

/* order with money but no paid payment yet -> number of days since the order date (0 if no date), else null */
function noFirstPay(o) {
  if (o.stage === 'received' || !(itemsTotal(o) > 0)) return null;
  if (S.payments.some(p => p.orderId === o.id && p.paid)) return null;
  return o.orderDate ? Math.max(0, -diffDays(o.orderDate)) : 0;
}
function noFirstBadge(o) {
  const d = noFirstPay(o);
  if (d === null) return '';
  return pill(d >= NOFIRST_DAYS ? 'bad' : 'warn', 'بدون دفعة أولى' + (d ? ' · ' + plural(d) : ''));
}
function noFirstAlerts(alerts) {
  S.orders.forEach(o => {
    const d = noFirstPay(o);
    if (d !== null && d >= NOFIRST_DAYS)
      alerts.push({
        k: 'warn',
        x: 1,
        t: `الطلب ${o.ref} بدون دفعة أولى`,
        s: factoryName(o.factoryId) + ' · صارله ' + plural(d),
        act: 'open-order',
        id: o.id
      });
  });
}

/* paid share of factory totals for the home bar: never shows 100% before everything is paid */
const paidPct = (paid, total) => {
  const x = total > 0 ? (paid / total) * 100 : 0;
  return x >= 100 ? 100 : Math.max(0, Math.floor(x));
};

/* tags under a phone order row: «بدون دفعة أولى» while nothing is paid (goes away by itself once paid)
   and «جاهز للشحن» while the order is ready, so both show from the list without opening the order */
function orderTags(o) {
  const t = noFirstBadge(o) + (o.stage === 'ready' ? pill('warn', 'جاهز للشحن') : '');
  return t ? `<span class="ph-tags">${t}</span>` : '';
}
