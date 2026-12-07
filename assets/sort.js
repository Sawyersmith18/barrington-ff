// ---------- click any column header to sort a table (click again to reverse) ----------
(() => {
  const state = new WeakMap();
  const val = (cell) => {
    const t = ((cell && cell.textContent) || '').trim();
    if (!t || t === '—') return null;
    const s = t.replace(/,/g, '').replace(/[−–]/g, '-').replace(/^\+/, '').replace(/%$/, '');
    return /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : t.toLowerCase();
  };
  const sortTable = (table) => {
    const st = state.get(table);
    const tb = table.tBodies[0];
    if (!st || !tb || tb.rows.length < 2) return;
    const rows = [...tb.rows].map((r, i) => ({ r, i, v: val(r.cells[st.col]) }));
    rows.sort((a, b) => {
      if (a.v === null && b.v === null) return a.i - b.i;
      if (a.v === null) return 1;
      if (b.v === null) return -1;
      const c = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v));
      return c * st.dir || a.i - b.i;
    });
    rows.forEach(({ r }) => tb.appendChild(r));
  };
  let busy = false;
  const obs = new MutationObserver(() => {
    if (busy) return;
    busy = true;
    document.querySelectorAll('table[data-row-key]').forEach((t) => { if (state.has(t)) sortTable(t); });
    obs.takeRecords();
    busy = false;
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('click', (ev) => {
    const th = ev.target.closest('thead th');
    const table = th && th.closest('table[data-row-key]');
    if (!table) return;
    const col = th.cellIndex;
    const prev = state.get(table);
    let dir;
    if (prev && prev.col === col) dir = -prev.dir;
    else {
      const first = [...(table.tBodies[0] ? table.tBodies[0].rows : [])].map((r) => val(r.cells[col])).find((v) => v !== null);
      dir = typeof first === 'number' ? -1 : 1;
    }
    state.set(table, { col, dir });
    table.querySelectorAll('thead th').forEach((h) => h.removeAttribute('aria-sort'));
    th.setAttribute('aria-sort', dir === 1 ? 'ascending' : 'descending');
    busy = true; sortTable(table); obs.takeRecords(); busy = false;
  });
})();
