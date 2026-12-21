/* Supabase database adapter.
   Gives the app a small Firestore-like API (collection/doc/onSnapshot/set/delete) on top of one
   table `docs(col, id, data)`. Everything stays in sync between devices through:
   1) Supabase Realtime (instant updates while the page is open),
   2) a full refresh when the phone wakes up / the tab becomes visible / the internet comes back,
   3) a light safety refresh every 2 minutes while the page is visible.
   The screen is redrawn only when something really changed:
   - a refresh that brings back the same data does not redraw (no more "refresh" every 2 minutes),
   - the realtime echo of our own save does not redraw a second time,
   - an older echo / an older refresh can not put back an old value over a save we just made
     (e.g. order stage jumping back to «جاهز» for a moment after «تحديد كمشحون»). */
function makeDb(sb) {
  const PAGE = 1000; // Supabase returns at most 1000 rows per request, so we page through bigger collections
  const REFRESH_MS = 120000;
  const gid = () => {
    const a = new Uint8Array(15);
    crypto.getRandomValues(a);
    return Array.from(a, b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
  };
  const stores = {}, // col -> Map(id -> data)
    listeners = {}, // col -> [fn]
    limits = {}, // col -> newest-N limit (e.g. activity log), undefined = everything
    inflight = {}; // col -> running fetch promise (avoid duplicate requests)
  const st = col => stores[col] || (stores[col] = new Map());
  const emit = col => (listeners[col] || []).forEach(f => f());
  const got = {}; // col -> loaded at least once (the first load always draws)

  /* same content? (keys sorted: the database returns json keys in its own order) */
  const norm = v =>
    Array.isArray(v)
      ? v.map(norm)
      : v && typeof v === 'object'
        ? Object.keys(v)
            .sort()
            .reduce((o, k) => ((o[k] = norm(v[k])), o), {})
        : v;
  const same = (a, b) => a === b || JSON.stringify(norm(a)) === JSON.stringify(norm(b));

  /* our own saves: col -> Map(id -> { t: time of the last save, n: realtime echoes still on their way }) */
  const OWN_MS = 15000;
  const own = {};
  const ownOf = col => own[col] || (own[col] = new Map());
  function markOwn(col, id) {
    const o = ownOf(col).get(id) || { n: 0 };
    o.n++;
    o.t = Date.now();
    ownOf(col).set(id, o);
  }
  function unmarkOwn(col, id) {
    const o = ownOf(col).get(id);
    if (o && o.n > 0) o.n--;
  }
  const ownFresh = (col, id) => {
    const o = ownOf(col).get(id);
    return !!o && Date.now() - o.t <= OWN_MS;
  };

  /* ---- realtime ---- */
  let chan = null,
    retryTimer = null;
  function ensureChannel() {
    if (chan) return;
    let me = null;
    me = chan = sb
      .channel('docs-all')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, p => {
        const row = p.new && p.new.col ? p.new : p.old;
        if (!row || !row.col) return;
        const m = st(row.col);
        if (ownFresh(row.col, row.id)) {
          const o = ownOf(row.col).get(row.id);
          if (o.n > 0) o.n--;
          if (o.n > 0) return; // echo of an older save of ours; a newer one is still on its way
        }
        if (p.eventType === 'DELETE') {
          if (!m.has(row.id)) return;
          m.delete(row.id);
        } else {
          if (m.has(row.id) && same(m.get(row.id), p.new.data)) return; // nothing new (usually our own save)
          m.set(row.id, p.new.data);
        }
        emit(row.col);
      })
      .subscribe(status => {
        if (chan !== me) return; // old channel we closed ourselves -> ignore its CLOSED
        if (status === 'SUBSCRIBED') refreshAll();
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          // drop the broken channel and open a fresh one shortly (catch-up refresh happens on SUBSCRIBED)
          clearTimeout(retryTimer);
          retryTimer = setTimeout(() => {
            chan = null;
            try {
              sb.removeChannel(me);
            } catch (e) {}
            ensureChannel();
          }, 3000);
        }
      });
  }

  /* ---- reading ---- */
  async function fetchCol(col, errcb) {
    if (inflight[col]) return inflight[col];
    const run = (async () => {
      const t0 = Date.now();
      const rows = [];
      const lim = limits[col];
      for (let from = 0; ; from += PAGE) {
        let q = sb.from('docs').select('id,data').eq('col', col);
        q = lim ? q.order('created_at', { ascending: false }) : q.order('id');
        const to = lim ? Math.min(from + PAGE, lim) - 1 : from + PAGE - 1;
        const { data, error } = await q.range(from, to);
        if (error) {
          if (errcb) errcb(error);
          return;
        }
        rows.push(...data);
        if (data.length < to - from + 1 || (lim && rows.length >= lim)) break;
      }
      const m = st(col);
      const next = new Map();
      rows.forEach(r => next.set(r.id, r.data));
      // a save made while this refresh was on its way (or not confirmed yet) wins over the older copy
      ownOf(col).forEach((o, id) => {
        if (o.t >= t0 || (o.n > 0 && Date.now() - o.t <= OWN_MS)) {
          if (m.has(id)) next.set(id, m.get(id));
          else next.delete(id);
        }
      });
      let changed = !got[col] || next.size !== m.size;
      if (!changed)
        for (const [id, d] of next)
          if (!m.has(id) || !same(m.get(id), d)) {
            changed = true;
            break;
          }
      got[col] = true;
      if (!changed) return; // same data -> no redraw
      m.clear();
      next.forEach((d, id) => m.set(id, d));
      emit(col);
    })();
    inflight[col] = run;
    try {
      await run;
    } finally {
      delete inflight[col];
    }
  }
  let lastRefresh = 0;
  function refreshAll() {
    lastRefresh = Date.now();
    Object.keys(listeners).forEach(c => {
      if (listeners[c].length) fetchCol(c);
    });
  }
  // phone woke up / tab visible again / internet back -> catch up on anything missed
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastRefresh > 5000) refreshAll();
  });
  window.addEventListener('online', () => {
    refreshAll();
    if (typeof toast === 'function') toast('رجع الاتصال بالإنترنت');
  });
  window.addEventListener('offline', () => {
    if (typeof toast === 'function') toast('ماكو إنترنت. التعديلات ما تنحفظ لحد ما يرجع الاتصال', 'bad');
  });
  setInterval(() => {
    if (document.visibilityState === 'visible' && Date.now() - lastRefresh > REFRESH_MS - 1000) refreshAll();
  }, REFRESH_MS);

  /* ---- writing ---- */
  const write = async (col, id, d) => {
    markOwn(col, id);
    const { error } = await sb
      .from('docs')
      .upsert({ col, id, data: d, updated_at: new Date().toISOString() }, { onConflict: 'col,id' });
    if (error) {
      unmarkOwn(col, id);
      throw error;
    }
    st(col).set(id, d);
    emit(col);
  };
  const del = async (col, id) => {
    markOwn(col, id);
    const { error, count } = await sb.from('docs').delete({ count: 'exact' }).eq('col', col).eq('id', id);
    if (error || count === 0) unmarkOwn(col, id);
    if (error) throw error;
    if (count === 0) throw new Error('not_allowed'); // row-level security refused (not admin)
    st(col).delete(id);
    emit(col);
  };

  function listen(col, fire, errcb) {
    (listeners[col] = listeners[col] || []).push(fire);
    ensureChannel();
    if (got[col] || st(col).size) fire(); // data already loaded (another listener on the same collection)
    fetchCol(col, errcb);
    return () => {
      listeners[col] = listeners[col].filter(f => f !== fire);
    };
  }
  function collection(col, opt) {
    opt = opt || {};
    return {
      doc(id) {
        id = id || gid();
        return {
          id,
          set: d => write(col, id, d),
          delete: () => del(col, id),
          get: async () => {
            const { data, error } = await sb.from('docs').select('data').eq('col', col).eq('id', id).maybeSingle();
            if (error) throw error;
            return { exists: !!data, data: () => (data ? data.data : undefined) };
          }
        };
      },
      add: async d => {
        const id = gid();
        await write(col, id, d);
        return { id };
      },
      orderBy(f, dir) {
        return collection(col, Object.assign({}, opt, { ob: f, dir: dir || 'asc' }));
      },
      limit(n) {
        return collection(col, Object.assign({}, opt, { lim: n }));
      },
      onSnapshot(cb, errcb) {
        if (opt.lim) limits[col] = Math.max(limits[col] || 0, opt.lim * 2); // newest rows only (e.g. activity log)
        const fire = () => {
          let rows = [...st(col).entries()].map(([id, data]) => ({ id, data }));
          if (opt.ob) {
            rows.sort((a, b) => {
              const x = a.data[opt.ob],
                y = b.data[opt.ob];
              return (x > y ? 1 : x < y ? -1 : 0) * (opt.dir === 'desc' ? -1 : 1);
            });
          }
          if (opt.lim) rows = rows.slice(0, opt.lim);
          cb({ docs: rows.map(r => ({ id: r.id, data: () => r.data })) });
        };
        return listen(col, fire, errcb);
      }
    };
  }
  return {
    collection: c => collection(c),
    refresh: refreshAll,
    doc(path) {
      const [col, id] = path.split('/');
      return {
        set: d => write(col, id, d),
        onSnapshot(cb, errcb) {
          const fire = () => {
            const d = st(col).get(id);
            cb({ exists: d !== undefined, data: () => d });
          };
          return listen(col, fire, errcb);
        }
      };
    }
  };
}
