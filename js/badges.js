/* Small display-only signs (they never change data or money):
   - «بدون دفعة أولى · N أيام»: order with money and no paid payment yet. Shown on the order card/row and inside
     the order; disappears by itself once a payment is paid. Turns red and goes to «يحتاج انتباهك» after NOFIRST_DAYS.
   - «جاهز للشحن» tag on phone order rows.
   - paid % under the home bar (paidPct). The net amount next to it is netParts() in accounts.js. */
const NOFIRST_DAYS = 3;

/* order with money but no paid payment yet -> number of days since the order date (0 if no date), else null */
function noFirstPay(o) {
  if (o.noDeposit || o.stage === 'received' || !(itemsTotal(o) > 0)) return null; // noDeposit: «ما يحتاج دفعة أولى» (orderbar.js)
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
