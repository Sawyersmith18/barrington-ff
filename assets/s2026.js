// 2026 season tab, team draft history and the draft-board highlight.

dash.calc('standings_2026', {
  title: '2026 standings with all-play and luck',
  description: 'Regular season only; PF and PA are ESPN’s official totals. All-play = record if each team played everyone every week. Expected wins = all-play win share × games played. Luck = wins minus expected wins. Close = decided by under 10 points. Left on bench = best possible lineup minus actual score.',
  inputs: ['games_2026', 'teams_2026', 'seasons'],
  fn: (allGames, teams, seasons) => { const games = allGames.filter((x) => !x.playoff); return teams.map((t) => {
    const r2 = (x) => Math.round(x * 100) / 100;
    const espn = seasons.find((r) => r.year === FF_META.season && r.manager === t.manager) || {};
    const g = games.filter((x) => x.manager === t.manager).sort((a, b) => a.week - b.week);
    const n = g.length;
    const sum = (f, rows = g) => rows.reduce((a, x) => a + x[f], 0);
    const wins = g.filter((x) => x.result === 'W');
    const apw = sum('allplay_w'), apl = sum('allplay_l');
    const exp = apw + apl ? (apw / (apw + apl)) * n : 0;
    const mean = sum('pts') / n;
    let k = 0;
    for (let i = n - 1; i >= 0 && g[i].result === g[n - 1].result; i--) k += 1;
    return {
      manager: t.manager, manager_name: t.manager_name, team: t.team, division: t.division,
      w: wins.length, l: n - wins.length, pf: espn.pf ?? r2(sum('pts')), pa: espn.pa ?? r2(sum('opp_pts')), ppg: r2(mean),
      ap_w: apw, ap_l: apl, ap_pct: Math.round((1000 * apw) / (apw + apl)) / 1000, exp_w: r2(exp), luck: r2(wins.length - exp),
      highs: g.filter((x) => x.week_high).length, lows: g.filter((x) => x.week_low).length,
      best: Math.max(...g.map((x) => x.pts)), worst: Math.min(...g.map((x) => x.pts)),
      sd: Math.round(10 * Math.sqrt(g.reduce((a, x) => a + (x.pts - mean) ** 2, 0) / n)) / 10,
      close_w: wins.filter((x) => x.margin < 10).length, close_l: g.filter((x) => x.result === 'L' && x.margin > -10).length,
      left: r2(sum('left_on_bench')), eff: Math.round((1000 * sum('pts')) / sum('optimal')) / 1000,
      perfect: g.filter((x) => x.left_on_bench <= 0.01).length, moves: t.moves, streak: `${g[n - 1].result}${k}`,
    };
  }).sort((a, b) => b.w - a.w || b.pf - a.pf); },
});

dash.calc('h2h_2026', {
  title: '2026 head-to-head records',
  description: 'Each manager’s regular-season record against each opponent they have played in 2026.',
  inputs: ['games_2026'],
  fn: (games) => {
    const m = new Map();
    for (const g of games.filter((x) => !x.playoff)) {
      const k = `${g.manager}|${g.opp}`;
      if (!m.has(k)) m.set(k, { pair: k, manager: g.manager, manager_name: g.manager_name, opp: g.opp, opp_name: g.opp_name, w: 0, l: 0, pf: 0, pa: 0 });
      const e = m.get(k);
      if (g.result === 'W') e.w += 1; else e.l += 1;
      e.pf = Math.round((e.pf + g.pts) * 100) / 100; e.pa = Math.round((e.pa + g.opp_pts) * 100) / 100;
    }
    return [...m.values()].map((e) => ({ ...e, record: `${e.w}-${e.l}` }));
  },
});

dash.calc('records_2026', {
  title: '2026 season records so far',
  description: 'Single-week bests and worsts so far, playoff weeks included.',
  inputs: ['games_2026'],
  fn: (games) => {
    const pick = (rows, f, dir) => [...rows].sort((a, b) => (dir === 'max' ? b[f] - a[f] : a[f] - b[f]))[0];
    const wins = games.filter((g) => g.result === 'W'), losses = games.filter((g) => g.result === 'L');
    const row = (id, label, g, value, detail) => ({ id, label, manager_name: g.manager_name, week: g.week, value: Math.round(value * 100) / 100, detail });
    const hi = pick(games, 'pts', 'max'), lo = pick(games, 'pts', 'min'), bl = pick(wins, 'margin', 'max'), cl = pick(wins, 'margin', 'min');
    const hl = pick(losses, 'pts', 'max'), lw = pick(wins, 'pts', 'min'), bench = pick(games, 'left_on_bench', 'max');
    const comb = [...wins].sort((a, b) => b.pts + b.opp_pts - (a.pts + a.opp_pts))[0];
    return [
      row('high', 'Highest score', hi, hi.pts, `${hi.result === 'W' ? 'beat' : 'lost to'} ${hi.opp_name}`),
      row('low', 'Lowest score', lo, lo.pts, `${lo.result === 'W' ? 'beat' : 'lost to'} ${lo.opp_name}`),
      row('blowout', 'Biggest blowout (margin)', bl, bl.margin, `over ${bl.opp_name}, ${bl.pts}–${bl.opp_pts}`),
      row('closest', 'Closest game (margin)', cl, cl.margin, `over ${cl.opp_name}, ${cl.pts}–${cl.opp_pts}`),
      row('hiloss', 'Highest score in a loss', hl, hl.pts, `lost to ${hl.opp_name} (${hl.opp_pts})`),
      row('lowwin', 'Lowest score in a win', lw, lw.pts, `beat ${lw.opp_name} (${lw.opp_pts})`),
      row('combined', 'Highest-scoring game (combined)', comb, comb.pts + comb.opp_pts, `${comb.manager_name} ${comb.pts}, ${comb.opp_name} ${comb.opp_pts}`),
      row('bench', 'Most points left on the bench', bench, bench.left_on_bench, `${bench.result === 'W' ? 'won anyway' : 'lost'} vs ${bench.opp_name}`),
    ];
  },
});

dash.calc('pos_2026', {
  title: '2026 starter points by position',
  description: 'Points from each manager’s starting lineup by player position (flex and superflex players count at their own position), every week played so far, playoffs included.',
  inputs: ['games_2026', 'teams_2026'],
  fn: (games, teams) => {
    const keys = ['qb', 'rb', 'wr', 'te', 'k', 'dst', 'p'];
    const rows = teams.map((t) => {
      const g = games.filter((x) => x.manager === t.manager);
      const r = { manager: t.manager, manager_name: t.manager_name };
      for (const k of keys) r[k] = Math.round(g.reduce((a, x) => a + x[k], 0) * 100) / 100;
      return r;
    });
    for (const k of keys) [...rows].sort((a, b) => b[k] - a[k]).forEach((r, i) => { r[`${k}_rank`] = i + 1; });
    return rows.sort((a, b) => keys.reduce((s, k) => s + b[k], 0) - keys.reduce((s, k) => s + a[k], 0));
  },
});

dash.calc('s26_overview', {
  title: '2026 headline numbers',
  description: 'Leaders for the top of the 2026 tab; the high score includes playoff weeks.',
  inputs: ['standings_2026', 'games_2026'],
  fn: (st, games) => {
    const top = (f, dir = 'max') => [...st].sort((a, b) => (dir === 'max' ? b[f] - a[f] : a[f] - b[f]))[0];
    const hi = [...games].sort((a, b) => b.pts - a.pts)[0];
    const pf = top('pf'), ap = top('ap_w'), lk = top('luck'), ul = top('luck', 'min'), mv = top('moves');
    return [{ leader_name: st[0].manager_name, leader_w: st[0].w, leader_l: st[0].l, pf_name: pf.manager_name, pf: pf.pf,
      ap_name: ap.manager_name, ap_w: ap.ap_w, ap_l: ap.ap_l, lucky_name: lk.manager_name, lucky: lk.luck,
      unlucky_name: ul.manager_name, unlucky: ul.luck, high_name: hi.manager_name, high: hi.pts, high_week: hi.week,
      moves_name: mv.manager_name, moves: mv.moves }];
  },
});

// ---------- drawings ----------
ff.s26 = () => ff.rows('s26_overview')[0] || {};
const ff26Text = (name, f, fmt) => dash.draw(name, (el) => ff.text(el, ['s26_overview'], () => { const v = ff.s26()[f]; return fmt ? fmt(v) : v; }));
ff26Text('s26-leader', 'leader_name'); ff26Text('s26-leader-w', 'leader_w'); ff26Text('s26-leader-l', 'leader_l');
ff26Text('s26-pf-name', 'pf_name'); ff26Text('s26-pf', 'pf', ff.n2);
ff26Text('s26-ap-name', 'ap_name'); ff26Text('s26-ap-w', 'ap_w'); ff26Text('s26-ap-l', 'ap_l');
ff26Text('s26-t-pf', 'pf', ff.n2); ff26Text('s26-t-pf-name', 'pf_name');
ff26Text('s26-t-ap-w', 'ap_w'); ff26Text('s26-t-ap-l', 'ap_l'); ff26Text('s26-t-ap-name', 'ap_name');
ff26Text('s26-t-lucky', 'lucky', (v) => (v == null ? null : d3.format('+.2f')(v))); ff26Text('s26-t-lucky-name', 'lucky_name');
ff26Text('s26-t-unlucky', 'unlucky', (v) => (v == null ? null : d3.format('+.2f')(v))); ff26Text('s26-t-unlucky-name', 'unlucky_name');
ff26Text('s26-t-high', 'high', ff.n2); ff26Text('s26-t-high-name', 'high_name'); ff26Text('s26-t-high-week', 'high_week');
ff26Text('s26-t-moves', 'moves'); ff26Text('s26-t-moves-name', 'moves_name');

dash.draw('s26-standings', (tb) => ff.body(tb, ['standings_2026'], () => ff.rows('standings_2026').map((r) => ff.tr([r.manager], [
  r.manager_name, r.team, [r.w, 'num'], [r.l, 'num'], [ff.n2(r.pf), 'num'], [ff.n2(r.pa), 'num'], [ff.n2(r.ppg), 'num'],
  [r.ap_w, 'num'], [r.ap_l, 'num'], [ff.n2(r.exp_w), 'num'], [d3.format('+.2f')(r.luck), 'num'], [r.highs, 'num'], [r.lows, 'num'],
  [r.close_w, 'num'], [r.close_l, 'num'], [ff.n2(r.left), 'num'], [d3.format('.1%')(r.eff), 'num'], [r.perfect, 'num'], [r.moves, 'num'], r.streak]))));

dash.draw('s26-h2h', (table) => {
  const st = ff.state(['h2h_2026', 'standings_2026']);
  table.classList.toggle('dash-skeleton', st === 'loading');
  if (st !== 'ok') { table.replaceChildren(); return; }
  const order = ff.rows('standings_2026');
  const h = ff.rows('h2h_2026');
  const head = document.createElement('thead'); const hr = document.createElement('tr');
  const th0 = document.createElement('th'); th0.textContent = 'vs →'; hr.append(th0);
  for (const o of order) { const th = document.createElement('th'); th.textContent = o.manager_name; th.className = 'ff-fin'; hr.append(th); }
  head.append(hr);
  const body = document.createElement('tbody');
  for (const a of order) {
    const tr = document.createElement('tr');
    const td0 = document.createElement('td'); td0.textContent = a.manager_name; tr.append(td0);
    for (const b of order) {
      const td = document.createElement('td'); td.className = 'ff-fin';
      if (a.manager === b.manager) { td.classList.add('self'); td.textContent = '·'; }
      else {
        const e = h.find((x) => x.manager === a.manager && x.opp === b.manager);
        if (e) {
          td.dataset.source = 'h2h_2026'; td.dataset.field = 'record';
          td.dataset.where = `manager=${encodeURIComponent(a.manager)}&opp=${encodeURIComponent(b.manager)}`;
          td.textContent = e.record; td.classList.add(e.w > e.l ? 'w' : e.l > e.w ? 'l' : 'tie');
          td.title = `${a.manager_name} ${e.pf} – ${b.manager_name} ${e.pa}`;
        }
      }
      tr.append(td);
    }
    body.append(tr);
  }
  table.replaceChildren(head, body);
});

dash.draw('s26-weekly', (table) => {
  const st = ff.state(['games_2026', 'standings_2026']);
  table.classList.toggle('dash-skeleton', st === 'loading');
  if (st !== 'ok') { table.replaceChildren(); return; }
  const order = ff.rows('standings_2026');
  const g = ff.rows('games_2026');
  const weeks = [...new Set(g.map((x) => x.week))].sort((a, b) => a - b);
  const head = document.createElement('thead'); const hr = document.createElement('tr');
  const th0 = document.createElement('th'); th0.textContent = 'Manager'; hr.append(th0);
  for (const w of weeks) { const th = document.createElement('th'); const po = w > (FF_META.reg_weeks || 13); th.textContent = po ? `Wk ${w} (PO)` : `Wk ${w}`; if (po) th.title = 'Playoff week'; th.className = 'num'; hr.append(th); }
  head.append(hr);
  const body = document.createElement('tbody');
  for (const a of order) {
    const tr = document.createElement('tr');
    const td0 = document.createElement('td'); td0.textContent = a.manager_name; tr.append(td0);
    for (const w of weeks) {
      const x = g.find((y) => y.week === w && y.manager === a.manager);
      const td = document.createElement('td'); td.className = 'num';
      if (x) {
        td.dataset.source = 'games_2026'; td.dataset.field = 'pts';
        td.dataset.where = `week=${w}&manager=${encodeURIComponent(a.manager)}`;
        td.textContent = ff.n2(x.pts);
        td.classList.add(x.result === 'W' ? 'w' : 'l');
        if (x.week_high) td.classList.add('hi');
        if (x.week_low) td.classList.add('lo');
        td.title = `Week ${w}${x.playoff ? ` (${x.bracket || 'playoffs'})` : ''}: ${x.result} vs ${x.opp_name}, ${x.pts}–${x.opp_pts}`;
      }
      tr.append(td);
    }
    body.append(tr);
  }
  table.replaceChildren(head, body);
});

dash.draw('s26-records', (tb) => ff.body(tb, ['records_2026'], () => ff.rows('records_2026').map((r) => ff.tr([r.id], [
  r.label, r.manager_name, [r.week, 'num'], [ff.n2(r.value), 'num'], [r.detail, 'muted']]))));

dash.draw('s26-pos', (tb) => ff.body(tb, ['pos_2026'], () => ff.rows('pos_2026').map((r) => {
  const keys = ['qb', 'rb', 'wr', 'te', 'k', 'dst', 'p'];
  const tr = ff.tr([r.manager], [r.manager_name, ...keys.map((k) => [ff.n2(r[k]), 'num'])]);
  keys.forEach((k, i) => { const td = tr.children[i + 1]; if (r[`${k}_rank`] === 1) td.classList.add('ff-best'); if (r[`${k}_rank`] === 12) td.classList.add('ff-worst'); });
  return tr;
})));

ff.POS26 = ['QB', 'RB', 'WR', 'TE', 'K', 'DST', 'P'];
dash.draw('s26-bestpos-mode', (sel) => {
  sel.replaceChildren(new Option('Season total as a starter', 'season'), new Option('Best single game', 'game'));
  sel.value = ff.param('bpm', 'season');
  sel.onchange = () => dash.setParams({ bpm: sel.value === 'season' ? null : sel.value });
});
dash.draw('s26-bestpos', (table) => {
  const st = ff.state(['players_2026', 'standings_2026']);
  table.classList.toggle('dash-skeleton', st === 'loading');
  if (st !== 'ok') { table.replaceChildren(); return; }
  const order = ff.rows('standings_2026');
  const ps = ff.rows('players_2026');
  const game = ff.param('bpm', 'season') === 'game';
  const head = document.createElement('thead'); const hr = document.createElement('tr');
  for (const t of ['Manager', ...ff.POS26]) { const th = document.createElement('th'); th.textContent = t; hr.append(th); }
  head.append(hr);
  const body = document.createElement('tbody');
  // league-wide row first: season total summed across teams, or the best single started game
  const ov = document.createElement('tr'); ov.className = 'ff-overall';
  const ov0 = document.createElement('td'); ov0.textContent = 'League best'; ov.append(ov0);
  for (const pos of ff.POS26) {
    const td = document.createElement('td');
    let name = null, pts = null, note = '';
    if (game) {
      const p = ps.filter((x) => x.position === pos && x.best_week_pts > 0).sort((x, y) => y.best_week_pts - x.best_week_pts)[0];
      if (p) { name = p.player; pts = p.best_week_pts; note = ` · Wk ${p.best_week} · ${p.manager_name}`; }
    } else {
      const m = new Map();
      for (const x of ps.filter((y) => y.position === pos && y.start_games > 0)) {
        const e = m.get(x.player) || { pts: 0, who: [] };
        e.pts += x.start_pts; e.who.push(x.manager_name); m.set(x.player, e);
      }
      const best = [...m.entries()].sort((a, b) => b[1].pts - a[1].pts)[0];
      if (best) { name = best[0]; pts = best[1].pts; note = ` · ${best[1].who.join(', ')}`; }
    }
    if (name) {
      const nm = document.createElement('div'); nm.textContent = name;
      const pt = document.createElement('div'); pt.className = 'ff-pick-pos'; pt.textContent = `${ff.n2(pts)} pts${note}`;
      td.append(nm, pt);
    }
    ov.append(td);
  }
  body.append(ov);
  for (const a of order) {
    const tr = document.createElement('tr');
    const td0 = document.createElement('td'); td0.textContent = a.manager_name; tr.append(td0);
    for (const pos of ff.POS26) {
      const p = game
        ? ps.filter((x) => x.manager === a.manager && x.position === pos && x.best_week_pts > 0).sort((x, y) => y.best_week_pts - x.best_week_pts)[0]
        : ps.find((x) => x.manager === a.manager && x.position === pos && x.team_pos_rank === 1);
      const td = document.createElement('td');
      if (p) {
        const nm = document.createElement('div'); nm.textContent = p.player;
        const pt = document.createElement('div'); pt.className = 'ff-pick-pos';
        const v = document.createElement('span');
        v.dataset.source = 'players_2026'; v.dataset.field = game ? 'best_week_pts' : 'start_pts';
        v.dataset.where = `manager=${encodeURIComponent(p.manager)}&player=${encodeURIComponent(p.player)}`;
        v.textContent = ff.n2(game ? p.best_week_pts : p.start_pts);
        pt.append(v, game ? ` pts · Wk ${p.best_week}` : ` pts · ${p.start_games} starts`);
        td.append(nm, pt);
      }
      tr.append(td);
    }
    body.append(tr);
  }
  table.replaceChildren(head, body);
});

dash.draw('s26-team', (sel) => {
  const ts = [...ff.rows('teams_2026')].sort((a, b) => a.manager_name.localeCompare(b.manager_name));
  sel.replaceChildren(...ts.map((t) => new Option(`${t.manager_name} · ${t.team}`, t.manager)));
  sel.value = ff.param('t26', 'Sawyer');
  sel.onchange = () => dash.setParams({ t26: sel.value });
});
dash.draw('s26-team-players', (tb) => ff.body(tb, ['players_2026'], () => {
  const m = ff.param('t26', 'Sawyer');
  return ff.rows('players_2026').filter((p) => p.manager === m)
    .sort((a, b) => ff.POS26.indexOf(a.position) - ff.POS26.indexOf(b.position) || b.start_pts - a.start_pts)
    .map((p) => ff.tr([p.manager, p.player], [p.player, p.position, [p.start_games, 'num'], [ff.n2(p.start_pts), 'num'], [ff.n2(p.ppg), 'num'],
      [ff.n2(p.bench_pts), 'num'], [ff.n2(p.best_week_pts), 'num'], [p.best_week, 'num'], p.how, [p.draft_round, 'num']]));
}));

dash.draw('s26-topweeks', (tb) => ff.body(tb, ['top_weeks_2026'], () => ff.rows('top_weeks_2026').slice(0, 15).map((r) => ff.tr([r.id], [
  [r.week, 'num'], r.player, r.position, r.manager_name, [ff.n2(r.pts), 'num']]))));
dash.draw('s26-remaining', (tb) => ff.body(tb, ['remaining_2026'], () => ff.rows('remaining_2026').map((r) => ff.tr([r.id], [
  [r.week, 'num'], r.manager_name, r.opp_name]))));
dash.draw('s26-steals', (tb) => ff.body(tb, ['players_2026'], () => ff.rows('players_2026')
  .filter((p) => p.how === 'Drafted' && p.draft_round >= 8 && !['K', 'DST', 'P'].includes(p.position))
  .sort((a, b) => b.start_pts - a.start_pts).slice(0, 12)
  .map((p) => ff.tr([p.manager, p.player], [p.manager_name, p.player, p.position, [p.draft_round, 'num'], [ff.n2(p.start_pts), 'num'], [ff.n2(p.ppg), 'num']]))));
dash.draw('s26-early', (tb) => ff.body(tb, ['players_2026'], () => ff.rows('players_2026')
  .filter((p) => p.how === 'Drafted' && p.draft_round <= 2)
  .sort((a, b) => a.start_pts - b.start_pts)
  .map((p) => ff.tr([p.manager, p.player], [p.manager_name, p.player, p.position, [p.draft_round, 'num'], [p.start_games, 'num'], [ff.n2(p.start_pts), 'num'], [ff.n2(p.ppg), 'num']]))));
dash.draw('s26-pickups', (tb) => ff.body(tb, ['players_2026'], () => ff.rows('players_2026')
  .filter((p) => p.how !== 'Drafted').sort((a, b) => b.start_pts - a.start_pts).slice(0, 15)
  .map((p) => ff.tr([p.manager, p.player], [p.manager_name, p.player, p.position, [p.start_games, 'num'], [ff.n2(p.start_pts), 'num'], p.how]))));

// ---------- every player a manager has drafted (team page and drafts tab) ----------
ff.mgrPlayers = (tb) => ff.body(tb, ['manager_players'], () => ff.rows('manager_players')
  .filter((r) => r.manager === ff.mgr())
  .sort((a, b) => b.times - a.times || b.last_year - a.last_year || a.best_round - b.best_round || a.player.localeCompare(b.player))
  .map((r) => ff.tr([r.pair], [r.player, r.position, [r.times, 'num'], r.first_year, r.last_year, [r.best_round, 'num'], [r.years, 'muted']])));
ff.mgrPlayersCount = (el) => ff.text(el, ['manager_players'], () => ff.rows('manager_players').filter((r) => r.manager === ff.mgr()).length);
dash.draw('team-players', ff.mgrPlayers);
dash.draw('team-players-count', ff.mgrPlayersCount);
dash.draw('dmp-table', ff.mgrPlayers);
dash.draw('dmp-count', ff.mgrPlayersCount);
dash.draw('dmp-summary', (el) => ff.text(el, ['manager_players'], () => {
  const rs = ff.rows('manager_players').filter((r) => r.manager === ff.mgr());
  if (!rs.length) return 'No draft picks on record.';
  const c = (f) => rs.filter(f).length;
  return `${c((r) => r.times === 1)} drafted once, ${c((r) => r.times === 2)} twice, ${c((r) => r.times >= 3)} three or more times.`;
}));
dash.draw('dmp-select', (sel) => {
  const ms = [...ff.rows('managers')].sort((a, b) => (a.status === b.status ? a.manager_name.localeCompare(b.manager_name) : a.status === 'current' ? -1 : 1));
  sel.replaceChildren(...ms.map((m) => new Option(m.status === 'current' ? m.manager_name : `${m.manager_name} (former)`, m.manager)));
  sel.value = ff.mgr();
  sel.onchange = () => dash.setParams({ mgr: sel.value });
});

// ---------- draft board highlight ----------
dash.draw('draft-hl', (sel) => {
  const ms = [...ff.rows('managers')].sort((a, b) => (a.status === b.status ? a.manager_name.localeCompare(b.manager_name) : a.status === 'current' ? -1 : 1));
  sel.replaceChildren(new Option('Nobody', ''), ...ms.map((m) => new Option(m.manager_name, m.manager)));
  sel.value = ff.param('hl', '');
  sel.onchange = () => dash.setParams({ hl: sel.value || null });
});

// ---------- leaders at each position: league-wide or one team ----------
dash.calc('pos_leaders_2026', {
  title: '2026 leaders by position, league and team',
  description: 'Top three players at each position for the whole league (scope All) and for each team, every week so far (playoffs included): most points while in a starting lineup (league-wide totals add up a player’s starts across teams), and the best single started game.',
  inputs: ['players_2026', 'teams_2026'],
  fn: (ps, teams) => {
    const out = [];
    const scopes = [['All', ps], ...teams.map((t) => [t.manager, ps.filter((x) => x.manager === t.manager)])];
    for (const [scope, rows] of scopes) {
      for (const pos of ['QB', 'RB', 'WR', 'TE', 'K', 'DST', 'P']) {
        const m = new Map();
        for (const p of rows.filter((x) => x.position === pos)) {
          if (!m.has(p.player)) m.set(p.player, { player: p.player, pts: 0, starts: 0, teams: [] });
          const e = m.get(p.player);
          e.pts = Math.round((e.pts + p.start_pts) * 100) / 100; e.starts += p.start_games;
          if (p.start_games > 0) e.teams.push(p.manager_name);
        }
        const season = [...m.values()].filter((e) => e.starts > 0).sort((a, b) => b.pts - a.pts).slice(0, 3);
        const game = rows.filter((x) => x.position === pos && x.best_week_pts > 0).sort((a, b) => b.best_week_pts - a.best_week_pts).slice(0, 3);
        for (let i = 0; i < 3; i++) {
          const s = season[i] || {}, g = game[i] || {};
          if (!s.player && !g.player) continue;
          out.push({ key: `${scope}|${pos}|${i + 1}`, scope, pos, rank: i + 1,
            season_player: s.player ?? null, season_teams: s.teams ? s.teams.join(', ') : null, season_pts: s.pts ?? null, season_starts: s.starts ?? null,
            game_player: g.player ?? null, game_team: g.manager_name ?? null, game_pts: g.best_week_pts ?? null, game_week: g.best_week ?? null });
        }
      }
    }
    return out;
  },
});
dash.draw('s26-posleaders-team', (sel) => {
  const ts = [...ff.rows('teams_2026')].sort((a, b) => a.manager_name.localeCompare(b.manager_name));
  sel.replaceChildren(new Option('Whole league', 'All'), ...ts.map((t) => new Option(`${t.manager_name} · ${t.team}`, t.manager)));
  sel.value = ff.param('plt', 'All');
  sel.onchange = () => dash.setParams({ plt: sel.value === 'All' ? null : sel.value });
});
dash.draw('s26-posleaders', (tb) => ff.body(tb, ['pos_leaders_2026'], () => {
  const sc = ff.param('plt', 'All');
  return ff.rows('pos_leaders_2026').filter((r) => r.scope === sc).map((r) => ff.tr([r.key], [
    r.pos, [r.rank, 'num'], r.season_player, [r.season_teams, 'muted'], [ff.n2(r.season_pts), 'num'], [r.season_starts, 'num'],
    r.game_player, [r.game_team, 'muted'], [ff.n2(r.game_pts), 'num'], [r.game_week, 'num']], r.rank === 1 ? 'ff-sep' : ''));
}));

// ---------- leaders by week ----------
dash.draw('s26-posleaders-week', (sel) => {
  const weeks = [...new Set(ff.rows('player_weeks_2026').map((r) => r.week))].sort((a, b) => a - b);
  sel.replaceChildren(new Option('Full season', ''), ...weeks.map((w) => new Option(`Week ${w}`, String(w))));
  sel.value = String(ff.param('plw', ''));
  sel.onchange = () => dash.setParams({ plw: sel.value ? Number(sel.value) : null });
  const wk = Number(ff.param('plw', 0)) || 0;
  const wrapS = document.getElementById('s26-posleaders-wrap'); const wrapW = document.getElementById('s26-posweek-wrap');
  if (wrapS) wrapS.hidden = !!wk;
  if (wrapW) wrapW.hidden = !wk;
});
ff.wkScope = (rows) => { const sc = ff.param('plt', 'All'); return sc === 'All' ? rows : rows.filter((r) => r.manager === sc); };
dash.draw('s26-posweek', (tb) => {
  const wk = Number(ff.param('plw', 0)) || 0;
  ff.body(tb, ['player_weeks_2026'], () => {
    if (!wk) return [];
    const rows = ff.wkScope(ff.rows('player_weeks_2026')).filter((r) => r.week === wk);
    const out = [];
    for (const pos of ff.POS26) {
      rows.filter((r) => r.position === pos).sort((a, b) => b.pts - a.pts).slice(0, 3)
        .forEach((r, i) => out.push(ff.tr([r.id], [pos, [i + 1, 'num'], r.player, [r.manager_name, 'muted'], [ff.n2(r.pts), 'num']], i === 0 ? 'ff-sep' : '')));
    }
    return out;
  });
});
dash.draw('s26-posgrid', (table) => {
  const st = ff.state(['player_weeks_2026']);
  table.classList.toggle('dash-skeleton', st === 'loading');
  if (st !== 'ok') { table.replaceChildren(); return; }
  const rows = ff.wkScope(ff.rows('player_weeks_2026'));
  const weeks = [...new Set(rows.map((r) => r.week))].sort((a, b) => a - b);
  const head = document.createElement('thead'); const hr = document.createElement('tr');
  for (const t of ['Week', ...ff.POS26]) { const th = document.createElement('th'); th.textContent = t; hr.append(th); }
  head.append(hr);
  const body = document.createElement('tbody');
  const league = ff.param('plt', 'All') === 'All';
  for (const w of weeks) {
    const tr = document.createElement('tr');
    const td0 = document.createElement('td'); td0.textContent = `Wk ${w}`; tr.append(td0);
    for (const pos of ff.POS26) {
      const p = rows.filter((r) => r.week === w && r.position === pos).sort((a, b) => b.pts - a.pts)[0];
      const td = document.createElement('td');
      if (p) {
        const nm = document.createElement('div'); nm.textContent = p.player;
        const pt = document.createElement('div'); pt.className = 'ff-pick-pos';
        const v = document.createElement('span');
        v.dataset.source = 'player_weeks_2026'; v.dataset.field = 'pts';
        v.dataset.where = `id=${encodeURIComponent(p.id)}`;
        v.textContent = ff.n2(p.pts);
        pt.append(v, league ? ` · ${p.manager_name}` : ' pts');
        td.append(nm, pt);
      }
      tr.append(td);
    }
    body.append(tr);
  }
  table.replaceChildren(head, body);
});
