/* Orders page filter as chips (instead of the long dropdown).
   Only the filters in ORDER_CHIPS are shown. The original <select id="s_orders"> stays in the page (hidden), so the
   list code in shell.js/views.js is unchanged: a chip just sets the select and fires its "change" event.
   A filter opened from the home page (e.g. «جاهزة للشحن») that is not a chip shows as an extra active chip.
   Counts here follow the same rules as ordersList() in views.js — change both together. */
const ORDER_CHIPS = [
  ['', 'الطلبات الحالية'],
  ['all', 'كل الطلبات'],
  ['late', 'المتأخرة'],
  ['nofirst', 'بدون دفعة أولى']
];
function orderChipCount(st) {
  return S.orders.filter(o => {
    if (st === '') return o.stage !== 'shipped' && o.stage !== 'received';
    if (st === 'late') {
      const t = oi(o).timing;
      return !!(t && t.k === 'bad');
    }
    if (st === 'nofirst') return noFirstPay(o) !== null;
    return true;
  }).length;
}
function mountOrderChips(opts) {
  const sel = $('#s_orders');
  if (!sel) return;
  const cur = FL.orders.st;
  const list = ORDER_CHIPS.slice();
  if (!list.some(c => c[0] === cur)) {
    const o = opts.find(x => x[0] === cur);
    if (o) list.push(o);
  }
  const html = list
    .map(c => {
      const on = c[0] === cur,
        n = ORDER_CHIPS.some(x => x[0] === c[0]) ? orderChipCount(c[0]) : null;
      return `<button type="button" class="ochip${on ? ' on' : ''}${c[0] === 'late' && n ? ' bad' : ''}${c[0] === 'nofirst' && n ? ' warn' : ''}" role="tab" aria-selected="${on}" data-st="${c[0]}">${c[1]}${n !== null ? `<span class="n">${n}</span>` : ''}</button>`;
    })
    .join('');
  sel.hidden = true;
  sel.insertAdjacentHTML('afterend', `<div class="ochips" role="tablist" aria-label="تصفية">${html}</div>`);
  const box = sel.nextElementSibling;
  box.addEventListener('click', e => {
    const b = e.target.closest('.ochip');
    if (!b) return;
    sel.value = b.dataset.st;
    sel.dispatchEvent(new Event('change'));
    box.querySelectorAll('.ochip').forEach(x => {
      const on = x === b;
      x.classList.toggle('on', on);
      x.setAttribute('aria-selected', on);
    });
  });
}
