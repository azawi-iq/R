/* Accounts (Guangzhou / Yiwu): switching and balances */
const DEFAULT_CO = 'main';
let ACTIVE = null;
const cid = d => d.companyId || DEFAULT_CO;
function coName(id) {
  const c = S.companies.find(x => x.id === id);
  return c ? c.name : '—';
}
function setCompanies(list) {
  let l = list.slice();
  if (LOCK_CO) {
    l = l.filter(c => c.id === LOCK_CO);
    if (!l.length) l.push({ id: LOCK_CO, name: LOCK_CO === 'yiwu' ? 'ايو' : LOCK_CO, virtual: true });
  }
  if (!LOCK_CO && !l.some(c => c.id === DEFAULT_CO)) l.push({ id: DEFAULT_CO, name: 'الشركة الرئيسية', virtual: true });
  l.sort(
    (a, b) => (a.id === DEFAULT_CO ? -1 : 0) - (b.id === DEFAULT_CO ? -1 : 0) || (a.createdAt || 0) - (b.createdAt || 0)
  );
  S.companies = l;
  let sv = null;
  try {
    sv = localStorage.getItem('ts_company');
  } catch (e) {}
  if (!ACTIVE || !l.some(c => c.id === ACTIVE)) ACTIVE = sv && l.some(c => c.id === sv) ? sv : l[0].id;
  SCOPED.forEach(c => {
    S[c] = RAW[c].filter(d => cid(d) === ACTIVE);
  });
}
function switchCompany(id) {
  if (!S.companies.some(c => c.id === id)) return;
  ACTIVE = id;
  try {
    localStorage.setItem('ts_company', id);
  } catch (e) {}
  SCOPED.forEach(c => {
    S[c] = RAW[c].filter(d => cid(d) === ACTIVE);
  });
  Object.keys(FL).forEach(k => {
    FL[k].q = '';
    FL[k].st = '';
  });
  setCar('');
  WCAR = null;
  closeModal(true);
  render();
  window.scrollTo(0, 0);
  const vw = $('#view');
  if (vw) {
    vw.classList.remove('enter');
    void vw.offsetWidth;
    vw.classList.add('enter');
  }
}
function cstats(id) {
  const co = S.companies.find(c => c.id === id) || {};
  const z = () => ({ USD: 0, CNY: 0 }),
    bal = z(),
    paid = z(),
    commit = z(),
    dep = z(),
    out = z();
  const key = c => (c === 'CNY' ? 'CNY' : 'USD');
  bal.USD = +co.openUSD || 0;
  bal.CNY = +co.openCNY || 0;
  RAW.ledger
    .filter(l => cid(l) === id)
    .forEach(l => {
      const a = +l.amount || 0,
        k = key(l.currency);
      if (l.type === 'out') {
        bal[k] -= a;
        out[k] += a;
      } else {
        bal[k] += a;
        dep[k] += a;
      }
    });
  RAW.orders
    .filter(o => cid(o) === id)
    .forEach(o => {
      const k = key(o.currency);
      const pd = RAW.payments.filter(p => p.orderId === o.id && p.paid).reduce((a, p) => a + (+p.amount || 0), 0);
      paid[k] += pd;
      bal[k] -= pd;
      commit[k] += Math.max(itemsTotal(o) - pd, 0);
    });
  ['USD', 'CNY'].forEach(k => {
    [bal, paid, commit, dep, out].forEach(o => (o[k] = r2(o[k])));
  });
  return {
    bal,
    paid,
    commit,
    dep,
    out,
    open: { USD: +co.openUSD || 0, CNY: +co.openCNY || 0 },
    limit: { USD: +co.limitUSD || 0, CNY: +co.limitCNY || 0 },
    co
  };
}
function coBlock(st) {
  return ['USD', 'CNY']
    .filter(k => st.bal[k] || st.commit[k] || st.limit[k] || st.dep[k] || st.paid[k])
    .map(k => {
      const lim = st.limit[k],
        use = st.commit[k],
        pct = lim ? Math.min(100, (use / lim) * 100) : 0,
        avail = lim ? lim - use : null;
      const cell = (l, v, bad) => `<div><small>${l}</small><b${bad ? ' class="neg"' : ''}>${v}</b></div>`;
      return `<div class="cob"><div class="cob-h"><small>رصيد الحساب · ${k === 'USD' ? 'دولار $' : 'يوان ¥'}</small><b class="${st.bal[k] < 0 ? 'neg' : ''}">${st.bal[k] < 0 ? 'عليك ' + money(-st.bal[k], k) : money(st.bal[k], k)}</b></div>
    <div class="cob-g">${cell('الالتزامات', money(use, k))}${lim ? cell('الحد', money(lim, k)) + cell('المتاح', money(avail, k), avail < 0) : ''}</div>
    ${lim ? `<div class="prog" role="img" aria-label="استهلاك الحد ${Math.round(pct)} بالمئة"><i class="p1" style="width:${pct}%;background:${use > lim ? 'var(--bad)' : pct > 85 ? 'var(--warn)' : 'var(--ok)'}"></i></div>` : ''}</div>`;
    })
    .join('');
}
function companyCard() {
  const st = cstats(ACTIVE),
    rows = coBlock(st);
  return `<div class="card"><h3>حساب «${esc(coName(ACTIVE))}» <button class="btn ghost sm" data-act="open-company" data-id="${ACTIVE}">${ico('db', 14)} التفاصيل</button></h3>${rows || `<span style="color:var(--mute)">لم تُضبط أرصدة هذه الشركة بعد.${CANEDIT ? ' افتح التفاصيل لإضافة الرصيد الافتتاحي أو الحد.' : ''}</span>`}</div>`;
}
function companyForm(c0, back) {
  const e = c0 || {};
  openModal(
    c0 ? 'تعديل الحساب' : 'حساب جديد',
    `${fld('اسم الحساب (مثلاً كوانزو أو ايو)', inp('name', e.name, 'text', 'required'))}<div class="grid2">${fld('بادئة رقم الوجبة', inp('batchPrefix', e.id ? batchCfg(e.id).p : '', 'text', 'dir="ltr" placeholder="مثلاً ZA أو rasool no." style="white-space:pre"'))}${fld('أول رقم للوجبات', inp('batchStart', e.id ? batchCfg(e.id).s : +e.batchStart || 1, 'number', 'step="1"'))}</div><div class="hint" style="margin-top:-4px">النظام يقترح الرقم الجاي لحاله: أعلى رقم مسجّل + 1، وما يقبل رقم مكرر بنفس الحساب. اكتب المسافة إذا تريدها بين البادئة والرقم (مثلاً «ZA » يطلع ZA 136).</div>${fld('ملاحظات', ta('note', e.note))}<div class="hint">كل حساب منفصل بالكامل: مصانعه وطلباته ودفعاته وشركة الشحن مالته. تبدّل بين الحسابات من الزر اللي فوك.</div>`,
    {
      back,
      del: c0 && !c0.virtual && c0.id !== DEFAULT_CO ? ['companies', c0.id] : null,
      onSubmit: async f => {
        const name = val(f, 'name');
        if (!name) {
          ferr('اكتب اسم الحساب', 'name');
          return;
        }
        if (S.companies.some(x => x.id !== e.id && norm(x.name) === norm(name))) {
          ferr('يوجد حساب بنفس الاسم', 'name');
          return;
        }
        const id = e.id || newId('companies');
        await put('companies', {
          id,
          createdAt: e.createdAt || Date.now(),
          name,
          openUSD: +e.openUSD || 0,
          openCNY: +e.openCNY || 0,
          limitUSD: +e.limitUSD || 0,
          limitCNY: +e.limitCNY || 0,
          batchPrefix: f.elements.batchPrefix.value.replace(/^\s+/, ''),
          batchStart: Math.max(1, parseInt(val(f, 'batchStart'), 10) || 1),
          note: val(f, 'note')
        });
        closeModal();
        toast('تم حفظ الحساب');
      }
    }
  );
}
function ledgerForm(companyId) {
  openModal(
    'حركة على الحساب',
    `<div class="grid2">${fld(
      'النوع',
      sel(
        'type',
        [
          ['in', 'إيداع (دخل للحساب)'],
          ['out', 'سحب (خرج من الحساب)']
        ],
        'in'
      )
    )}${fld(
      'العملة',
      sel(
        'currency',
        [
          ['USD', 'دولار $'],
          ['CNY', 'يوان ¥']
        ],
        'USD'
      )
    )}${fld('المبلغ', inp('amount', '', 'number', 'required'))}${fld('التاريخ', inp('date', todayISO(), 'date'))}</div>${fld('ملاحظة', inp('note', ''))}`,
    {
      back: () => openCompany(companyId),
      onSubmit: async f => {
        const amount = num2(val(f, 'amount'));
        if (!(amount > 0)) {
          ferr('اكتب مبلغاً أكبر من صفر', 'amount');
          return;
        }
        await put('ledger', {
          id: newId('ledger'),
          companyId,
          type: val(f, 'type'),
          currency: val(f, 'currency'),
          amount: r2(amount),
          date: val(f, 'date') || todayISO(),
          note: val(f, 'note'),
          at: Date.now()
        });
        closeModal();
        toast('تم تسجيل الحركة');
      }
    }
  );
}
function openCompany(id) {
  const draw = () => {
    const co = S.companies.find(c => c.id === id);
    if (!co) {
      closeModal(true);
      return '';
    }
    const st = cstats(id);
    const led = RAW.ledger
      .filter(l => cid(l) === id)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || 0) - (a.at || 0))
      .slice(0, 60);
    const rows = led
      .map(
        l =>
          `<li><div class="t"><b>${l.type === 'out' ? 'سحب' : 'إيداع'} · ${money(l.amount, l.currency)}</b><small>${fmtD(l.date)}${l.note ? ' · ' + esc(l.note) : ''}</small></div><div class="r">${ADMIN ? `<button class="icon" data-act="del-ask" data-col="ledger" data-id="${l.id}" aria-label="حذف">${ico('trash', 16)}</button>` : ''}</div></li>`
      )
      .join('');
    return `${coBlock(st) || '<div class="hint">لا توجد أرقام بعد. أضف رصيداً افتتاحياً أو إيداعاً.</div>'}
    ${co.note ? `<div class="hint">${esc(co.note)}</div>` : ''}
    <div><h3 style="margin-bottom:6px">حركات الحساب</h3><ul class="list">${rows || '<li style="color:var(--mute)">لا توجد حركات</li>'}</ul></div>
    <div class="mf">${id !== ACTIVE ? `<button class="btn ghost" type="button" data-act="use-company" data-id="${id}">التحويل لهذه الشركة</button>` : ''}<button class="btn ghost" type="button" data-act="edit-company" data-id="${id}">${ico('edit', 16)} إعدادات</button><button class="btn" type="button" data-act="new-ledger" data-id="${id}">${ico('plus', 16)} إيداع / سحب</button></div>`;
  };
  const co = S.companies.find(c => c.id === id);
  if (!co) return;
  openModal(co.name, draw(), {
    wide: true,
    refresh: () => {
      const f = $('#mform');
      if (f) {
        const h = draw();
        if (h) f.innerHTML = h;
      }
    }
  });
}
function withAcct(id, fn) {
  const keep = {};
  SCOPED.forEach(c => {
    keep[c] = S[c];
    S[c] = RAW[c].filter(d => cid(d) === id);
  });
  try {
    return fn();
  } finally {
    SCOPED.forEach(c => {
      S[c] = keep[c];
    });
  }
}
function acctSummary(id) {
  return withAcct(id, () => {
    const w = {},
      r = {};
    S.carriers.forEach(c => {
      const b = walletBal(c.id);
      Object.keys(b).forEach(k => addTo(w, k, b[k]));
    });
    S.orders.forEach(o => addTo(r, o.currency, ordRem(o)));
    return {
      w,
      r,
      open: S.orders.filter(o => o.stage !== 'received').length,
      car: S.carriers.map(c => c.name).join('، ')
    };
  });
}
/* net = balance at the shipping company − what is still owed to factories (display only, per currency) */
function netStat(a) {
  const cs = [...new Set([...Object.keys(a.w), ...Object.keys(a.r)])].filter(
    c => Math.abs(a.w[c] || 0) > 0.001 || Math.abs(a.r[c] || 0) > 0.001
  );
  if (!cs.length) return '';
  const parts = cs.map(c => {
    const n = r2((a.w[c] || 0) - (a.r[c] || 0));
    if (Math.abs(n) < 0.005) return `<span class="net-z">${money(0, c)}</span>`;
    return n > 0 ? `<span class="pos">يزيد لك ${money(n, c)}</span>` : `<span class="neg">تحتاج ترسل ${money(-n, c)}</span>`;
  });
  return `<div class="acct-net"><small>الصافي بعد تسديد المصانع</small><b>${parts.join(' · ')}</b><small>الرصيد − المتبقي للمصانع</small></div>`;
}
/* Accounts page: only the account picked at the top (كوانزو / ايو) + its money transfers to the shipping company */
let ACCT_M = '';
/* months as numbers (11/2026), quicker to read than names */
const monthName = ym => ym.slice(5, 7) + '/' + ym.slice(0, 4);
function companiesView() {
  const c = S.companies.find(x => x.id === ACTIVE) || S.companies[0];
  if (!c) return empty('ماكو حساب', '');
  const a = acctSummary(c.id);
  const head = `<div class="card acct-hero"><div class="acct-top"><div><h3 style="margin:0">حساب ${esc(c.name)}</h3><small style="color:var(--mute)">${esc(a.car || 'ما مضاف شركة شحن')}</small></div><div class="bar"><button class="btn ghost sm" data-act="edit-company" data-id="${esc(c.id)}">${ico('edit', 14)} تعديل الاسم</button>${ADMIN ? `<button class="btn ghost sm" data-act="new-company">${ico('plus', 14)} حساب جديد</button>` : ''}</div></div>
   <div class="acct-stats"><div><small>رصيدك عندهم</small><b>${balLine(a.w)}</b></div><div><small>المتبقي للمصانع</small><b>${multi(a.r)}</b></div><div><small>طلبات مفتوحة</small><b>${a.open}</b></div>${netStat(a)}</div></div>`;
  return head + transfersView();
}
function transfersView() {
  const all = S.ctx.filter(x => x.type === 'in').sort((p, q) => (q.date || '').localeCompare(p.date || '') || (q.at || 0) - (p.at || 0));
  if (!all.length)
    return `<div class="card" style="margin-top:12px"><h3>التحويلات</h3><p style="color:var(--mute);margin:0">ما مسجل تحويلات بهذا الحساب. سجّلها من الرئيسية ← «أرسلت فلوس».</p></div>`;
  const months = [...new Set(all.map(x => (x.date || '').slice(0, 7)).filter(Boolean))];
  if (ACCT_M !== 'all' && !months.includes(ACCT_M)) ACCT_M = months.includes(todayISO().slice(0, 7)) ? todayISO().slice(0, 7) : months[0];
  const list = ACCT_M === 'all' ? all : all.filter(x => (x.date || '').startsWith(ACCT_M));
  const ok = list.filter(x => x.status !== 'wait'),
    wait = all.filter(x => x.status === 'wait');
  const sum = (arr, f) => arr.reduce((s, x) => s + (f(x) || 0), 0);
  const iqd = sum(list, x => (x.payCur === 'IQD' ? +x.paid : 0)),
    usd = sum(list, x => (x.payCur === 'USD' ? +x.paid : 0)),
    got = sum(ok, x => (x.cur === 'CNY' ? +x.amt : 0));
  const chips = `<div class="chips acct-m" role="group">${months
    .map(m => `<button type="button" class="chip" data-act="acct-m" data-v="${m}" aria-pressed="${m === ACCT_M}">${monthName(m)}</button>`)
    .join('')}<button type="button" class="chip" data-act="acct-m" data-v="all" aria-pressed="${ACCT_M === 'all'}">الكل</button></div>`;
  const sumCard = `<div class="card" style="margin-top:12px"><h3 style="margin-bottom:8px">التحويلات · ${ACCT_M === 'all' ? 'كل الأشهر' : monthName(ACCT_M)}</h3>${chips}
   <div class="acct-got"><small>سجلوا لك</small><b>${money(got, 'CNY')}</b></div>
   <div class="acct-sum"><div><span>دفعت</span><span>${[iqd ? num(iqd) + ' د.ع' : '', usd ? num(usd) + ' $' : ''].filter(Boolean).join(' + ') || '—'}</span></div><div><span>عدد التحويلات</span><span>${list.length}</span></div></div>
   ${wait.length ? `<div class="acct-wait">⏳ ${wait.length === 1 ? 'حوالة بالانتظار' : wait.length + ' حوالات بالانتظار'}: ${[sum(wait, x => (x.payCur === 'IQD' ? +x.paid : 0)), sum(wait, x => (x.payCur === 'USD' ? +x.paid : 0))].map((v, i) => (v ? num(v) + (i ? ' $' : ' د.ع') : '')).filter(Boolean).join(' + ') || '—'}</div>` : ''}</div>`;
  const multiCar = S.carriers.length > 1;
  const row = x => {
    const d = x.date || '',
      w = x.status === 'wait',
      rc = (x.files || [])[0],
      age = w ? -diffDays(x.date) : 0;
    const paid = x.paid ? 'دفعت ' + num(x.paid) + ' ' + (x.payCur === 'USD' ? '$' : 'د.ع') : '';
    const main = w
      ? `<b style="color:var(--warn)">⏳ بالانتظار</b>`
      : `<b class="tx-y">${money(x.amt, x.cur)}</b>`;
    const sub = [w ? (age > 0 ? 'صارلها ' + plural(age) : 'اليوم') : '', paid].filter(Boolean).join(' · ');
    return `<div class="tx-row"><div class="tx-d"><b>${d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '—'}</b><small>${d.slice(0, 4)}</small></div><div class="t">${main}<small>${sub}${multiCar ? ' · ' + esc((byId('carriers', x.carrierId) || {}).name || '') : ''}${x.note ? ' · ' + esc(x.note) : ''}</small></div><div class="r">${rc ? `<button type="button" class="rcbtn" data-act="view-rc" data-id="${rc.id}" aria-label="صورة الوصل">🧾</button>` : ''}${w ? `<button type="button" class="btn sm" data-act="w-confirm" data-id="${x.id}">وصلت ✓</button>` : ''}${moneyEdit() ? `<button class="icon" style="width:30px;height:30px" data-act="edit-ctx" data-id="${x.id}" aria-label="تعديل">${ico('edit', 14)}</button>` : ''}</div></div>`;
  };
  return sumCard + `<div class="card" style="margin-top:12px">${list.length ? list.map(row).join('') : '<p style="color:var(--mute);margin:0">ما اكو تحويلات بهذا الشهر.</p>'}</div>`;
}
