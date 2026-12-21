/* Footer of the order page (one place to edit its buttons):
     row 1: next stage («تحديد كجاهز للشحن» / «تحديد كمشحون» …), undo stage, and the switch «ما يحتاج دفعة أولى»
     row 2: «تعديل الطلب» (main) + a small delete button next to it (admin only, asks before deleting)
   «ما يحتاج دفعة أولى» saves order.noDeposit = true (factories you have worked with for a long time):
   the «بدون دفعة أولى» badge and the home alert are not shown for that order (see badges.js). Money is untouched. */
function orderFooter(o) {
  const id = o.id;
  const next = NEXT[o.stage]
    ? `<button class="btn ghost of-stage" type="button" data-act="next-stage" data-id="${id}">${ico('check', 16)} ${NEXT[o.stage][1]}</button>`
    : '';
  const back = STAGE_BACK[o.stage]
    ? `<button class="btn ghost of-back" type="button" data-act="stage-back" data-id="${id}">↩ رجوع: ${stageName(STAGE_BACK[o.stage])}</button>`
    : '';
  const on = !!o.noDeposit;
  const tog = `<button class="of-tog${on ? ' on' : ''}" type="button" role="switch" aria-checked="${on}" data-act="no-dep" data-id="${id}"><span class="sw" aria-hidden="true"></span>ما يحتاج دفعة أولى</button>`;
  return `<div class="mf of">
    <div class="of-row">${next}${back}${tog}</div>
    <div class="of-row of-main"><button class="btn of-edit" type="button" data-act="edit-order" data-id="${id}">${ico('edit', 16)} تعديل الطلب</button><button class="btn ghost of-del" type="button" data-act="del-ask" data-col="orders" data-id="${id}" aria-label="حذف الطلب" title="حذف">${ico('trash', 18)}</button></div>
  </div>`;
}
function toggleNoDeposit(id) {
  const o = byId('orders', id);
  if (!o) return;
  const n = Object.assign({}, o);
  if (o.noDeposit) delete n.noDeposit;
  else n.noDeposit = true;
  put('orders', n)
    .then(() => toast(n.noDeposit ? 'تم: هذا الطلب ما يحتاج دفعة أولى' : 'رجع التذكير بالدفعة الأولى'))
    .catch(() => {});
}
