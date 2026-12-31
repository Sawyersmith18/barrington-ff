// A small stand-in for the dashboard runtime: loads the JSON files in /data,
// runs the calcs and drawings in calcs.js / app.js / s2026.js, and keeps
// selections in the URL so links can be shared.
(() => {
  const FILES = {
    seasons: 'data/seasons.json', playoff_games: 'data/playoff_games.json', draft_picks: 'data/draft_picks.json',
    managers: 'data/managers.json', formats: 'data/formats.json', records: 'data/records.json',
    placement_2025: 'data/placement_2025.json', games_history: 'data/games_history.json', top_weeks_history: 'data/top_weeks_history.json', updates: 'data/updates.json', posts: 'data/posts.json',
    games_2026: 'data/current/games.json', players_2026: 'data/current/players.json',
    top_weeks_2026: 'data/current/top_weeks.json', remaining_2026: 'data/current/remaining.json',
    teams_2026: 'data/current/teams.json', player_weeks_2026: 'data/current/player_weeks.json',
    predictions: 'data/current/predictions.json', pred_lineups: 'data/current/pred_lineups.json',
    backtest: 'data/current/backtest.json', model: 'data/current/model.json',
  };
  const store = {}; const calcs = {}; const draws = {}; const onData = [];
  const meta = (window.FF_META = { season: 2026, last_complete: 2025, week: 0, latest_draft: 2026 });
  const q = new URLSearchParams(location.search);
  let params = {};
  for (const [k, v] of q.entries()) params[k] = /^-?\d+$/.test(v) ? Number(v) : v;

  const data = (id) => {
    if (FILES[id]) return store[id] || { status: 'loading', data: null };
    const c = calcs[id];
    if (!c) return { status: 'missing', data: null };
    if (c.cache) return c.cache;
    const ins = c.inputs.map(data);
    if (ins.some((d) => d.status === 'error' || d.status === 'missing')) return { status: 'error', data: null };
    if (ins.some((d) => d.status !== 'ok')) return { status: 'loading', data: null };
    try { c.cache = { status: 'ok', data: c.fn(...ins.map((d) => d.data)) }; }
    catch (e) { console.error('calc', id, e); c.cache = { status: 'error', data: null }; }
    return c.cache;
  };
  let pending = false;
  const redraw = () => {
    pending = false;
    onData.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    for (const el of document.querySelectorAll('[data-draw]')) {
      if (el.closest('[hidden]')) continue;
      const fn = draws[el.dataset.draw];
      if (!fn) continue;
      try {
        if (typeof fn === 'function') fn(el);
        else {  // {mount, update}: mount once, then update with what mount returned
          if (!el.__ffMade) { el.replaceChildren(); el.__ffMade = { v: fn.mount ? fn.mount(el) : null }; }
          if (fn.update) fn.update(el, el.__ffMade.v);
        }
      } catch (e) { console.error('draw', el.dataset.draw, e); }
    }
  };
  const schedule = () => { if (!pending) { pending = true; requestAnimationFrame(redraw); } };

  window.dash = {
    colors: ['#2f6db5', '#d9822b', '#3a9a5b', '#b0457a', '#7a5cc2', '#8a8a8a', '#c4a21d'],
    calc: (id, spec) => { calcs[id] = { ...spec }; },
    data,
    draw: (name, fn) => { draws[name] = fn; },
    onData: (fn) => onData.push(fn),
    params: () => params,
    setParams: (p) => {
      params = { ...params, ...p };
      for (const k of Object.keys(params)) if (params[k] == null || params[k] === '') delete params[k];
      const u = new URL(location.href);
      u.search = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
      history.replaceState(null, '', u);
      schedule();
    },
    setLink: (id) => { const u = new URL(location.href); u.hash = id; history.replaceState(null, '', u); },
  };

  const fillMeta = () => {
    document.querySelectorAll('[data-yr=cur]').forEach((el) => { el.textContent = meta.season; });
    document.querySelectorAll('[data-yr=last]').forEach((el) => { el.textContent = meta.last_complete; });
    document.querySelectorAll('[data-wk]').forEach((el) => { el.textContent = el.dataset.wk === 'all' ? (meta.last_week || meta.week) : meta.week; });
    document.querySelectorAll('[data-nextwk]').forEach((el) => { el.textContent = meta.next_week ?? '—'; });
    document.querySelectorAll('[data-upd]').forEach((el) => { el.textContent = meta.updated_label || ''; });
    document.querySelectorAll('[data-inseason]').forEach((el) => { el.hidden = !meta.in_progress; });
  };

  window.addEventListener('DOMContentLoaded', async () => {
    try { Object.assign(meta, await (await fetch('data/meta.json', { cache: 'no-cache' })).json()); } catch (e) { console.warn('no meta', e); }
    fillMeta();
    redraw();
    await Promise.all(Object.entries(FILES).map(async ([id, url]) => {
      try {
        const r = await fetch(url, { cache: 'no-cache' });
        if (!r.ok) throw new Error(r.status);
        const j = await r.json();
        store[id] = { status: 'ok', data: Array.isArray(j) ? j : (j.rows || j) };
      } catch (e) { store[id] = { status: id === 'placement_2025' ? 'ok' : 'error', data: [] }; }
      schedule();
    }));
    schedule();
    document.addEventListener('click', (ev) => { if (ev.target.closest('.ff-tab')) schedule(); });
    let t = null;
    window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(schedule, 200); });
  });
})();
