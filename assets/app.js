// Drawings, tabs and controls.
const ff = (window.ff = {});
ff.POS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF', 'P'];
ff.posColor = (p) => dash.colors[Math.max(0, ff.POS.indexOf(p)) % dash.colors.length];
ff.n2 = (v) => (v == null ? null : d3.format(',.2f')(v));
ff.p3 = (v) => (v == null ? null : d3.format('.3f')(v).replace('0.', '.'));
ff.s3 = (v) => (v == null ? null : d3.format('+.3f')(v).replace('0.', '.'));
ff.pc = (v) => (v == null ? null : `${v}%`);
ff.state = (ids) => {
  const s = ids.map((id) => dash.data(id).status);
  if (s.some((x) => x === 'error' || x === 'missing')) return 'error';
  if (s.every((x) => x === 'ok')) return 'ok';
  if (s.includes('loading')) return 'loading';
  return 'wait';
};
ff.rows = (id) => {
  const d = dash.data(id);
  return d.status === 'ok' && Array.isArray(d.data) ? d.data : [];
};
ff.param = (k, dflt) => {
  const v = dash.params()[k];
  return v == null || v === '' ? dflt : v;
};
ff.tr = (key, cells, cls) => {
  const tr = document.createElement('tr');
  tr.dataset.key = key.map((k) => encodeURIComponent(String(k))).join(',');
  if (cls) tr.className = cls;
  for (const c of cells) {
    const [v, k] = Array.isArray(c) ? c : [c, ''];
    const td = document.createElement('td');
    td.textContent = v == null || v === '' ? '—' : String(v);
    if (k) td.className = k;
    tr.append(td);
  }
  return tr;
};
ff.body = (tb, ids, build) => {
  const st = ff.state(ids);
  tb.classList.toggle('dash-skeleton', st === 'loading');
  if (st !== 'ok') {
    tb.replaceChildren();
    if (st === 'error') {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 20; td.className = 'ff-err'; td.textContent = 'This table didn’t load.';
      tr.append(td); tb.append(tr);
    }
    return;
  }
  tb.replaceChildren(...build());
};
ff.text = (el, ids, fn) => {
  const st = ff.state(ids);
  el.classList.toggle('dash-skeleton', st === 'loading');
  let v = null;
  if (st === 'ok') v = fn();
  el.textContent = v == null || v === '' ? '—' : String(v);
};
ff.final2025 = () => ff.rows('playoff_games').find((g) => g.year === FF_META.last_complete && g.round === 'F');
ff.ov = () => ff.rows('overview')[0] || {};
ff.at = (m) => ff.rows('alltime').find((r) => r.manager === m);
ff.ROUND_ORDER = { R1: 0, SF: 1, F: 2, '3rd': 3 };

// ---- headline ----
dash.draw('lede-champ', (el) => ff.text(el, ['playoff_games'], () => ff.final2025()?.winner_name));
dash.draw('lede-ws', (el) => ff.text(el, ['playoff_games'], () => ff.final2025()?.winner_score));
dash.draw('lede-ls', (el) => ff.text(el, ['playoff_games'], () => ff.final2025()?.loser_score));
dash.draw('lede-ru', (el) => ff.text(el, ['playoff_games'], () => ff.final2025()?.loser_name));
dash.draw('lede-leader', (el) => ff.text(el, ['overview'], () => ff.ov().leader_2026_name));
dash.draw('lede-leader-w', (el) => ff.text(el, ['overview'], () => ff.ov().leader_2026_w));
dash.draw('lede-leader-l', (el) => ff.text(el, ['overview'], () => ff.ov().leader_2026_l));
dash.draw('t-seasons', (el) => ff.text(el, ['overview'], () => ff.ov().seasons_done));
dash.draw('t-champs', (el) => ff.text(el, ['overview'], () => ff.ov().champions_count));
dash.draw('t-mt', (el) => ff.text(el, ['overview'], () => ff.ov().most_titles));
dash.draw('t-mt-name', (el) => ff.text(el, ['overview'], () => ff.ov().most_titles_name));
dash.draw('t-bp', (el) => ff.text(el, ['overview'], () => ff.p3(ff.ov().best_pct)));
dash.draw('t-bp-name', (el) => ff.text(el, ['overview'], () => ff.ov().best_pct_name));
dash.draw('t-ap', (el) => ff.text(el, ['overview'], () => ff.ov().most_apps));
dash.draw('t-ap-name', (el) => ff.text(el, ['overview'], () => ff.ov().most_apps_name));

// ---- overview ----
dash.draw('champs', (tb) => ff.body(tb, ['champions'], () => ff.rows('champions')
  .map((c) => ff.tr([c.year], [c.year, c.manager_name, c.team, [c.seed, 'num'], c.record,
    c.runner_up, [c.runner_up_seed, 'num'], [c.score, 'num'], [c.opp_score, 'num']]))));

dash.draw('finish-grid', (table) => {
  const st = ff.state(['seasons', 'alltime']);
  table.classList.toggle('dash-skeleton', st === 'loading');
  if (st !== 'ok') { table.replaceChildren(); return; }
  const seasons = ff.rows('seasons');
  const years = [...new Set(seasons.map((r) => r.year))].sort();
  const order = ff.rows('alltime');
  const head = document.createElement('thead');
  const hr = document.createElement('tr');
  const th0 = document.createElement('th'); th0.textContent = 'Manager'; hr.append(th0);
  for (const y of years) { const th = document.createElement('th'); th.textContent = '’' + String(y).slice(2); th.className = 'ff-fin'; th.title = String(y); hr.append(th); }
  head.append(hr);
  const body = document.createElement('tbody');
  let sep = false;
  for (const a of order) {
    const tr = document.createElement('tr');
    if (a.status !== 'current') { tr.className = 'ff-former' + (sep ? '' : ' ff-sep'); sep = true; }
    const td0 = document.createElement('td'); td0.textContent = a.manager_name; tr.append(td0);
    for (const y of years) {
      const r = seasons.find((s) => s.year === y && s.manager === a.manager);
      const td = document.createElement('td');
      td.className = 'ff-fin';
      if (r) {
        td.dataset.source = 'seasons';
        td.dataset.where = `year=${y}&manager=${encodeURIComponent(a.manager)}`;
        if (r.in_progress) { td.classList.add('now'); td.textContent = `${r.wins}–${r.losses}`; }
        else if (r.final_place == null) { td.textContent = '?'; td.title = `${y}: played; final place not on record`; }
        else {
          td.dataset.field = 'final_place';
          td.textContent = String(r.final_place);
          if (r.final_place === 1) td.classList.add('p1');
          else if (r.final_place === 2) td.classList.add('p2');
          else if (r.made_playoffs && r.final_place <= 4) td.classList.add('p3');
          else if (r.made_playoffs) td.classList.add('po');
          if (r.final_place === r.league_size) td.classList.add('last');
        }
      }
      tr.append(td);
    }
    body.append(tr);
  }
  table.replaceChildren(head, body);
});

dash.draw('now-2026', (tb) => ff.body(tb, ['seasons'], () => ff.rows('seasons').filter((r) => r.in_progress)
  .sort((a, b) => b.wins - a.wins || b.pf - a.pf)
  .map((r) => ff.tr([r.year, r.manager], [r.manager_name, r.team, r.division, [r.wins, 'num'], [r.losses, 'num'],
    [ff.n2(r.pf), 'num'], [ff.n2(r.pa), 'num'], [ff.n2(r.pf_per_game), 'num']]))));

// ---- seasons ----
dash.draw('season-select', (sel) => {
  const years = ff.rows('formats').map((r) => r.year).sort((a, b) => b - a);
  sel.replaceChildren(...years.map((y) => new Option(y === FF_META.season && FF_META.in_progress ? `${y} (in progress)` : String(y), String(y))));
  sel.value = String(ff.param('season', FF_META.last_complete));
  sel.onchange = () => dash.setParams({ season: Number(sel.value) });
});
dash.draw('season-format', (el) => ff.text(el, ['formats'], () => {
  const f = ff.rows('formats').find((r) => r.year === Number(ff.param('season', FF_META.last_complete)));
  if (!f) return null;
  if (f.games == null) return `${f.teams} teams · ${f.source}`;
  const parts = [`${f.teams} teams`, `${f.games} regular-season games${f.in_progress ? ' so far' : ''}`, `${f.playoff_teams}-team playoff`];
  if (f.bye_rule && f.bye_rule !== 'newsletter') parts.push(`byes: ${f.bye_rule}`);
  parts.push(`source: ${f.source}`);
  return parts.join(' · ');
}));
dash.draw('season-table', (tb) => ff.body(tb, ['seasons'], () => {
  const y = Number(ff.param('season', FF_META.last_complete));
  return ff.rows('seasons').filter((r) => r.year === y)
    .sort((a, b) => (a.reg_rank ?? 99) - (b.reg_rank ?? 99) || b.wins - a.wins || (b.pf ?? 0) - (a.pf ?? 0))
    .map((r) => ff.tr([r.year, r.manager], [[r.reg_rank, 'num'], r.manager_name, r.team, r.division, [r.wins, 'num'], [r.losses, 'num'],
      [ff.n2(r.pf), 'num'], [ff.n2(r.pa), 'num'], [ff.n2(r.pf_per_game), 'num'], [r.playoff_seed, 'num'], r.playoff_result, [r.final_place, 'num']]));
}));
dash.draw('season-games', (tb) => ff.body(tb, ['playoff_games'], () => {
  const y = Number(ff.param('season', FF_META.last_complete));
  return ff.rows('playoff_games').filter((g) => g.year === y)
    .sort((a, b) => ff.ROUND_ORDER[a.round] - ff.ROUND_ORDER[b.round] || a.winner_seed - b.winner_seed)
    .map((g) => ff.tr([g.year, g.round, g.winner], [g.round_name, g.winner_name, [g.winner_seed, 'num'], g.loser_name, [g.loser_seed, 'num'],
      [g.winner_score, 'num'], [g.loser_score, 'num'], [g.note, 'muted']]));
}));
dash.onData(() => {
  const show = Number(ff.param('season', FF_META.last_complete)) === 2025;
  document.querySelectorAll('#cons-wrap').forEach((el) => { el.hidden = !show; });
});
dash.draw('season-cons', (tb) => ff.body(tb, ['placement_2025'], () => ff.rows('placement_2025')
  .map((g) => ff.tr([g.id], [g.game, g.winner_name, g.loser_name, [g.winner_score, 'num'], [g.loser_score, 'num']]))));

// ---- all-time ----
const ffStatusRows = (rows) => {
  let sep = false;
  return (r) => {
    if (r.status === 'current') return '';
    const c = 'ff-former' + (sep ? '' : ' ff-sep'); sep = true; return c;
  };
};
dash.draw('alltime-table', (tb) => ff.body(tb, ['alltime'], () => {
  const cls = ffStatusRows();
  return ff.rows('alltime').map((r) => ff.tr([r.manager], [r.manager_name, [r.seasons, 'num'], [r.wins, 'num'], [r.losses, 'num'],
    [ff.p3(r.win_pct), 'num'], [ff.n2(r.pf), 'num'], [ff.n2(r.pa), 'num'], [ff.n2(r.pf_per_game), 'num'], [ff.n2(r.pa_per_game), 'num'],
    [r.titles, 'num'], [r.finals, 'num'], [r.playoff_apps, 'num'], [ff.n2(r.avg_finish), 'num'], [r.reg_titles, 'num'],
    [r.now_w, 'num'], [r.now_l, 'num']], cls(r)));
}));

dash.draw('winpct-chart', (el) => {
  const st = ff.state(['alltime']);
  el.classList.toggle('dash-skeleton', st === 'loading');
  if (st !== 'ok') { el.replaceChildren(); if (st === 'error') { const p = document.createElement('p'); p.className = 'ff-err'; p.textContent = 'This chart didn’t load.'; el.append(p); } return; }
  const rows = ff.rows('alltime').filter((r) => r.status === 'current').sort((a, b) => b.win_pct - a.win_pct);
  const W = Math.max(280, el.clientWidth || 600);
  const rowH = 26, top = 8, bottom = 22;
  const svg = d3.create('svg').attr('width', W).attr('height', top + rows.length * rowH + bottom)
    .attr('role', 'img').attr('aria-label', 'Bar chart of all-time regular-season win percentage for each current manager');
  const meas = svg.append('g');
  el.replaceChildren(svg.node());
  let left = 60;
  rows.forEach((r) => { const t = meas.append('text').text(r.manager_name); left = Math.max(left, t.node().getComputedTextLength() + 12); });
  meas.remove();
  const right = 46;
  const x = d3.scaleLinear().domain([0, Math.max(0.75, d3.max(rows, (r) => r.win_pct))]).range([left, W - right]);
  const y = (i) => top + i * rowH;
  svg.append('line').attr('x1', x(0.5)).attr('x2', x(0.5)).attr('y1', top - 4).attr('y2', y(rows.length))
    .style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
  svg.append('text').attr('x', x(0.5)).attr('y', y(rows.length) + 14).attr('text-anchor', 'middle').text('.500');
  const tip = document.createElement('div'); tip.className = 'ff-tip'; tip.hidden = true; el.append(tip);
  const g = svg.selectAll('g.bar').data(rows).join('g').attr('class', 'bar').attr('transform', (d, i) => `translate(0,${y(i)})`);
  g.append('text').attr('x', left - 8).attr('y', rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((d) => d.manager_name);
  g.append('rect').attr('x', x(0)).attr('y', 4).attr('height', rowH - 8).attr('width', (d) => Math.max(1, x(d.win_pct) - x(0)))
    .attr('rx', 2).style('fill', dash.colors[0]);
  g.append('text').attr('class', 'ff-val').attr('x', (d) => x(d.win_pct) + 4).attr('y', rowH / 2).attr('dy', '0.35em').text((d) => ff.p3(d.win_pct));
  g.append('rect').attr('x', 0).attr('y', 0).attr('width', W).attr('height', rowH).style('fill', 'transparent')
    .on('pointermove', (ev, d) => {
      tip.hidden = false;
      tip.textContent = `${d.manager_name}: ${d.wins}–${d.losses} over ${d.stat_seasons} seasons with records, ${d.titles} title${d.titles === 1 ? '' : 's'}`;
      const [mx, my] = d3.pointer(ev, el);
      tip.style.left = `${Math.min(mx + 12, el.clientWidth - tip.offsetWidth - 4)}px`;
      tip.style.top = `${my + 12}px`;
    })
    .on('pointerleave', () => { tip.hidden = true; });
});

// ---- playoffs ----
dash.draw('po-table', (tb) => ff.body(tb, ['alltime'], () => {
  const cls = ffStatusRows();
  return ff.rows('alltime').map((r) => ff.tr([r.manager], [r.manager_name, [r.playoff_apps, 'num'], [r.byes, 'num'],
    [r.r1_w, 'num'], [r.r1_l, 'num'], [r.sf_w, 'num'], [r.sf_l, 'num'], [r.f_w, 'num'], [r.f_l, 'num'], [r.third_w, 'num'], [r.third_l, 'num'],
    [r.po_w, 'num'], [r.po_l, 'num'], [ff.p3(r.po_pct), 'num'], [ff.s3(r.clutch), 'num']], cls(r)));
}));
dash.draw('seeds', (tb) => ff.body(tb, ['seed_outcomes'], () => ff.rows('seed_outcomes')
  .map((r) => ff.tr([r.seed], [[r.seed, 'num'], [r.times, 'num'], [r.semis, 'num'], [r.finals, 'num'], [r.titles, 'num']]))));
dash.draw('upsets', (tb) => ff.body(tb, ['upsets'], () => ff.rows('upsets')
  .map((r) => ff.tr([r.round], [r.round_name, [r.games, 'num'], [r.upsets, 'num'], [ff.pc(r.upset_pct), 'num']]))));
dash.draw('big-upsets', (tb) => ff.body(tb, ['playoff_games'], () => ff.rows('playoff_games')
  .filter((g) => g.upset && g.round !== '3rd').sort((a, b) => b.seed_gap - a.seed_gap || a.year - b.year).slice(0, 10)
  .map((g) => ff.tr([g.year, g.round, g.winner], [g.year, g.round_name, g.winner_name, [g.winner_seed, 'num'], g.loser_name, [g.loser_seed, 'num'], g.loser_record]))));
dash.draw('kings', (tb) => ff.body(tb, ['seasons'], () => ff.rows('seasons').filter((r) => r.reg_rank === 1 && !r.in_progress)
  .sort((a, b) => a.year - b.year)
  .map((r) => ff.tr([r.year, r.manager], [r.year, r.manager_name, [r.wins, 'num'], [r.losses, 'num'], r.playoff_result]))));
dash.draw('rivals', (tb) => ff.body(tb, ['rivalries'], () => ff.rows('rivalries')
  .map((r) => ff.tr([r.pair], [r.pair, [r.meetings, 'num'], [r.a_wins, 'num'], [r.b_wins, 'num'], [r.years, 'muted']]))));

// ---- drafts ----
document.querySelectorAll('#pos-legend [data-pos]').forEach((sw) => { sw.style.backgroundColor = ff.posColor(sw.dataset.pos); });
dash.draw('draft-year', (sel) => {
  const years = [...new Set(ff.rows('draft_picks').map((p) => p.year))].sort((a, b) => b - a);
  sel.replaceChildren(...years.map((y) => new Option(String(y), String(y))));
  sel.value = String(ff.param('dyear', FF_META.latest_draft));
  sel.onchange = () => dash.setParams({ dyear: Number(sel.value) });
});
ff.pickCell = (p) => {
  const td = document.createElement('td');
  if (!p) return td;
  td.dataset.source = 'draft_picks';
  td.dataset.field = 'player';
  td.dataset.where = `year=${p.year}&overall=${p.overall}`;
  td.style.borderLeftColor = ff.posColor(p.position);
  if (p.manager === ff.param('hl', '')) td.classList.add('hl');
  const a = document.createElement('div'); a.className = 'ff-pick'; a.textContent = p.player;
  const b = document.createElement('div'); b.className = 'ff-pick-pos';
  b.textContent = [p.position, p.nfl_team, `#${p.overall}`].filter(Boolean).join(' · ');
  td.title = `${p.player}: round ${p.round}, pick ${p.pick_in_round} (#${p.overall} overall)`;
  td.append(a, b);
  return td;
};
dash.draw('draft-board', (table) => {
  const st = ff.state(['draft_picks']);
  table.classList.toggle('dash-skeleton', st === 'loading');
  if (st !== 'ok') { table.replaceChildren(); return; }
  const y = Number(ff.param('dyear', FF_META.latest_draft));
  const ps = ff.rows('draft_picks').filter((p) => p.year === y);
  const order = ps.filter((p) => p.round === 1).sort((a, b) => a.pick_in_round - b.pick_in_round);
  const head = document.createElement('thead'); const hr = document.createElement('tr');
  const th0 = document.createElement('th'); th0.textContent = 'Rd'; hr.append(th0);
  for (const p of order) {
    const th = document.createElement('th');
    const a = document.createElement('div'); a.textContent = p.manager_name;
    const b = document.createElement('div'); b.className = 'ff-pick-pos'; b.textContent = p.team;
    th.append(a, b); hr.append(th);
  }
  head.append(hr);
  const body = document.createElement('tbody');
  const maxR = d3.max(ps, (p) => p.round) || 0;
  for (let r = 1; r <= maxR; r++) {
    const tr = document.createElement('tr');
    const td0 = document.createElement('td'); td0.className = 'ff-rd'; td0.textContent = String(r); tr.append(td0);
    for (const o of order) tr.append(ff.pickCell(ps.find((p) => p.round === r && p.manager === o.manager)));
    body.append(tr);
  }
  table.replaceChildren(head, body);
});
document.querySelectorAll('#player-q').forEach((inp) => {
  let t = null;
  inp.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => dash.setParams({ q: inp.value.trim() }), 250);
  });
});
dash.draw('player-results', (tb) => ff.body(tb, ['draft_picks'], () => {
  const q = String(ff.param('q', '')).toLowerCase();
  if (q.length < 2) return [];
  return ff.rows('draft_picks').filter((p) => p.player.toLowerCase().includes(q))
    .sort((a, b) => a.player.localeCompare(b.player) || a.year - b.year).slice(0, 200)
    .map((p) => ff.tr([p.year, p.overall], [p.year, p.player, p.position, [p.round, 'num'], [p.overall, 'num'], p.manager_name, p.team]));
}));
dash.draw('first-overall', (tb) => ff.body(tb, ['first_overall'], () => ff.rows('first_overall')
  .map((r) => ff.tr([r.year], [r.year, r.manager_name, r.player, [r.finish, 'num']]))));
dash.draw('slot', (tb) => ff.body(tb, ['draft_slot'], () => ff.rows('draft_slot')
  .map((r) => ff.tr([r.slot], [[r.slot, 'num'], [r.seasons, 'num'], [r.titles, 'num'], [ff.pc(r.playoff_pct), 'num'], [ff.n2(r.avg_finish), 'num']]))));
dash.draw('loyalty', (tb) => ff.body(tb, ['loyalty'], () => ff.rows('loyalty').slice(0, 15)
  .map((r) => ff.tr([r.pair], [r.manager_name, r.player, [r.times, 'num'], [r.years, 'muted']]))));
dash.draw('most-drafted', (tb) => ff.body(tb, ['most_drafted'], () => ff.rows('most_drafted')
  .map((r) => ff.tr([r.player], [r.player, [r.times, 'num'], [r.managers, 'num'], [r.span, 'muted']]))));
dash.draw('r1mix', (tb) => ff.body(tb, ['r1_mix'], () => {
  const cls = ffStatusRows();
  return ff.rows('r1_mix').map((r) => ff.tr([r.manager], [r.manager_name, [r.QB, 'num'], [r.RB, 'num'], [r.WR, 'num'], [r.TE, 'num'], [r.total, 'num']], cls(r)));
}));

// ---- team pages ----
ff.mgr = () => ff.param('mgr', 'Sawyer');
dash.draw('team-select', (sel) => {
  const ms = [...ff.rows('managers')].sort((a, b) => (a.status === b.status ? a.manager_name.localeCompare(b.manager_name) : a.status === 'current' ? -1 : 1));
  sel.replaceChildren(...ms.map((m) => new Option(m.status === 'current' ? m.manager_name : `${m.manager_name} (former)`, m.manager)));
  sel.value = ff.mgr();
  sel.onchange = () => dash.setParams({ mgr: sel.value });
});
dash.draw('team-names', (el) => {
  el.dataset.where = `manager=${encodeURIComponent(ff.mgr())}`;
  ff.text(el, ['managers'], () => ff.rows('managers').find((m) => m.manager === ff.mgr())?.team_names);
});
const ffTile = (name, field, fmt) => dash.draw(name, (el) => {
  el.dataset.where = `manager=${encodeURIComponent(ff.mgr())}`;
  ff.text(el, ['alltime'], () => { const r = ff.at(ff.mgr()); return r ? (fmt ? fmt(r[field]) : r[field]) : null; });
});
ffTile('tm-w', 'wins'); ffTile('tm-l', 'losses'); ffTile('tm-yrs', 'seasons');
ffTile('tm-titles', 'titles'); ffTile('tm-finals', 'finals');
ffTile('tm-apps', 'playoff_apps'); ffTile('tm-pow', 'po_w'); ffTile('tm-pol', 'po_l');
ffTile('tm-avg', 'avg_finish', ff.n2); ffTile('tm-best', 'best_finish');
ffTile('tm-ppg', 'pf_per_game', ff.n2); ffTile('tm-papg', 'pa_per_game', ff.n2);
dash.draw('team-seasons', (tb) => ff.body(tb, ['seasons'], () => ff.rows('seasons').filter((r) => r.manager === ff.mgr())
  .sort((a, b) => b.year - a.year)
  .map((r) => ff.tr([r.year, r.manager], [r.year, r.team, [r.wins, 'num'], [r.losses, 'num'], [ff.n2(r.pf), 'num'], [ff.n2(r.pa), 'num'],
    [r.reg_rank, 'num'], [r.playoff_seed, 'num'], r.playoff_result, [r.final_place, 'num'], [r.first_pick_player, 'muted']]))));

dash.draw('team-chart', (el) => {
  const st = ff.state(['seasons']);
  el.classList.toggle('dash-skeleton', st === 'loading');
  if (st !== 'ok') { el.replaceChildren(); if (st === 'error') { const p = document.createElement('p'); p.className = 'ff-err'; p.textContent = 'This chart didn’t load.'; el.append(p); } return; }
  const all = ff.rows('seasons');
  const rs = all.filter((r) => r.manager === ff.mgr() && !r.in_progress && r.final_place != null).sort((a, b) => a.year - b.year);
  const years = [...new Set(all.filter((r) => !r.in_progress).map((r) => r.year))].sort();
  const W = Math.max(280, el.clientWidth || 600), H = 220;
  const m = { l: 34, r: 16, t: 14, b: 26 };
  const svg = d3.create('svg').attr('width', W).attr('height', H).attr('role', 'img')
    .attr('aria-label', `Final standing by season for ${rs[0]?.manager_name ?? 'this manager'}, 1 is champion`);
  el.replaceChildren(svg.node());
  const x = d3.scalePoint().domain(years).range([m.l, W - m.r]).padding(0.3);
  const y = d3.scaleLinear().domain([1, 12]).range([m.t, H - m.b]);
  for (const v of [1, 4, 6, 8, 10, 12]) {
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(v)).attr('y2', y(v)).style('stroke', 'var(--cds-chart-grid)');
    svg.append('text').attr('x', m.l - 6).attr('y', y(v)).attr('dy', '0.35em').attr('text-anchor', 'end').text(v === 1 ? '1st' : String(v));
  }
  const every = W < 520 ? 3 : 1;
  years.forEach((yr, i) => { if (i % every === 0) svg.append('text').attr('x', x(yr)).attr('y', H - 6).attr('text-anchor', 'middle').text(`’${String(yr).slice(2)}`); });
  if (!rs.length) return;
  const line = d3.line().defined((d, i, arr) => true).x((d) => x(d.year)).y((d) => y(d.final_place));
  // break the line where a season is missing
  let seg = [];
  const segs = [];
  rs.forEach((r, i) => { if (i && r.year !== rs[i - 1].year + 1) { segs.push(seg); seg = []; } seg.push(r); });
  segs.push(seg);
  for (const s of segs) svg.append('path').attr('d', line(s)).style('fill', 'none').style('stroke', dash.colors[0]).style('stroke-width', 2);
  const tip = document.createElement('div'); tip.className = 'ff-tip'; tip.hidden = true; el.append(tip);
  const dots = svg.selectAll('g.pt').data(rs).join('g').attr('class', 'pt').attr('transform', (d) => `translate(${x(d.year)},${y(d.final_place)})`);
  dots.append('circle').attr('r', 4.5).style('fill', (d) => (d.final_place === 1 ? 'var(--color-ok)' : dash.colors[0])).style('stroke', 'var(--color-bg)').style('stroke-width', 1.5);
  dots.append('text').attr('class', 'ff-val').attr('y', -9).attr('text-anchor', 'middle').text((d) => d.final_place);
  dots.append('circle').attr('r', 14).style('fill', 'transparent')
    .on('pointermove', (ev, d) => {
      tip.hidden = false;
      tip.textContent = d.wins == null ? `${d.year}: ${String(d.playoff_result).toLowerCase()} (no other stats kept)`
        : `${d.year} · ${d.team}: ${d.wins}–${d.losses}, ${d.playoff_result.toLowerCase()}, finished ${d.final_place} of ${d.league_size}`;
      const [mx, my] = d3.pointer(ev, el);
      tip.style.left = `${Math.max(0, Math.min(mx + 12, el.clientWidth - tip.offsetWidth - 4))}px`;
      tip.style.top = `${my + 12}px`;
    })
    .on('pointerleave', () => { tip.hidden = true; });
});

dash.draw('team-picks', (table) => {
  const st = ff.state(['draft_picks']);
  table.classList.toggle('dash-skeleton', st === 'loading');
  if (st !== 'ok') { table.replaceChildren(); return; }
  const ps = ff.rows('draft_picks').filter((p) => p.manager === ff.mgr());
  const years = [...new Set(ps.map((p) => p.year))].sort((a, b) => b - a);
  const head = document.createElement('thead'); const hr = document.createElement('tr');
  const th0 = document.createElement('th'); th0.textContent = 'Rd'; hr.append(th0);
  for (const y of years) { const th = document.createElement('th'); th.textContent = String(y); hr.append(th); }
  head.append(hr);
  const body = document.createElement('tbody');
  const maxR = d3.max(ps, (p) => p.round) || 0;
  for (let r = 1; r <= maxR; r++) {
    const tr = document.createElement('tr');
    const td0 = document.createElement('td'); td0.className = 'ff-rd'; td0.textContent = String(r); tr.append(td0);
    for (const y of years) {
      const here = ps.filter((p) => p.year === y && p.round === r);
      tr.append(ff.pickCell(here[0]));
    }
    body.append(tr);
  }
  table.replaceChildren(head, body);
});

// ---- fun ----
dash.draw('snubbed', (tb) => ff.body(tb, ['snubbed'], () => ff.rows('snubbed')
  .map((r) => ff.tr([r.year, r.manager], [r.year, r.manager_name, [r.pf_rank, 'num'], [r.wins, 'num'], [r.losses, 'num'], r.playoff_result]))));
dash.draw('most-pa', (tb) => ff.body(tb, ['most_pa'], () => ff.rows('most_pa').sort((a, b) => b.year - a.year)
  .map((r) => ff.tr([r.year], [r.year, r.manager_name, [ff.n2(r.pa), 'num'], [r.wins, 'num'], [r.losses, 'num'], r.playoff_result]))));
dash.draw('luckiest', (tb) => ff.body(tb, ['luck'], () => [...ff.rows('luck')].sort((a, b) => b.swing - a.swing || a.year - b.year).slice(0, 8)
  .map((r) => ff.tr([r.year, r.manager], [r.year, r.manager_name, [r.pf_rank, 'num'], [r.record_rank, 'num'], [d3.format('+')(r.swing), 'num']]))));
dash.draw('unluckiest', (tb) => ff.body(tb, ['luck'], () => [...ff.rows('luck')].sort((a, b) => a.swing - b.swing || a.year - b.year).slice(0, 8)
  .map((r) => ff.tr([r.year, r.manager], [r.year, r.manager_name, [r.pf_rank, 'num'], [r.record_rank, 'num'], [d3.format('+')(r.swing), 'num']]))));
dash.draw('streaks', (tb) => ff.body(tb, ['streaks'], () => {
  const cls = ffStatusRows();
  return ff.rows('streaks').map((r) => ff.tr([r.manager], [r.manager_name, [r.longest_streak, 'num'], r.streak_end, [r.miss_streak, 'num'],
    r.last_title ?? 'Never', [r.since_title, 'num']], cls(r)));
}));
// Record book: 'season' = each season's best (one row a year); 'top' = all-time top 10 from every score on file
ff.rbTop = () => ff.param('rbv', 'season') === 'top';
ff.rbYear = (r) => (r.note ? `${r.year} (thru Wk ${FF_META.last_week || FF_META.week})` : r.year);
dash.draw('rb-view', (sel) => {
  sel.replaceChildren(new Option('Best each season', 'season'), new Option('All-time top 10', 'top'));
  sel.value = ff.rbTop() ? 'top' : 'season';
  sel.onchange = () => dash.setParams({ rbv: sel.value === 'top' ? 'top' : null });
  document.querySelectorAll('.rb-rank').forEach((th) => { th.hidden = !ff.rbTop(); });
});
dash.draw('rb-note', (el) => {
  el.textContent = ff.rbTop()
    ? 'The 10 best ever, from every score on file: every team’s season total (2011 on, 2026 once it’s finished) and every game and player week from ESPN (2026 on). Before 2026 only each season’s best week was kept, so those seasons can appear once at most.'
    : 'Each season’s best: the league site’s records for 2011–2024, plus ESPN seasons (2026 on) from box scores. For 2025 only the season points record is known (from the final standings); its weekly highs weren’t kept.';
});
const ffRec = (name, cat, ids, topRows, cells) => dash.draw(name, (tb) => ff.body(tb, ids, () => {
  const top = ff.rbTop();
  const rs = top ? topRows().sort((a, b) => b.pts - a.pts).slice(0, 10)
    : ff.rows('records').filter((r) => r.category === cat).sort((a, b) => b.pts - a.pts);
  return rs.map((r, i) => {
    const tr = ff.tr([r.id], [[i + 1, 'num'], ...cells(r)]);
    tr.children[0].hidden = !top;
    return tr;
  });
}));
// years whose full detail is on file replace that year's single record
ff.rbMerge = (cat, detail) => {
  const yrs = new Set(detail.map((d) => d.year));
  return [...ff.rows('records').filter((r) => r.category === cat && !yrs.has(r.year)), ...detail];
};
ffRec('rec-season', 'Most points in a season', ['records', 'seasons'], () => ff.rows('seasons')
  .filter((s) => s.pf != null && !s.in_progress && s.year >= 2011)
  .map((s) => ({ id: `s|${s.year}|${s.manager}`, year: s.year, manager_name: s.manager_name, team: s.team, pts: s.pf })),
(r) => [ff.rbYear(r), r.manager_name, r.team, [ff.n2(r.pts), 'num']]);
ffRec('rec-teamweek', 'Most team points in a week', ['records', 'wl_games'], () => ff.rbMerge('Most team points in a week',
  ff.rows('wl_games').map((g) => ({ id: `g|${g.id}`, year: g.year, week: g.week, manager_name: g.manager_name, pts: g.pts }))),
(r) => [ff.rbYear(r), [r.week, 'num'], r.manager_name, [ff.n2(r.pts), 'num']]);
ffRec('rec-playerweek', 'Most player points in a week', ['records', 'top_weeks_history', 'top_weeks_2026'], () => ff.rbMerge('Most player points in a week', [
  ...ff.rows('top_weeks_history').filter((t) => t.year !== FF_META.season),
  ...ff.rows('top_weeks_2026').map((t) => ({ ...t, year: FF_META.season, id: `${FF_META.season}|${t.id}` })),
].map((t) => ({ id: `p|${t.id}`, year: t.year, week: t.week, player: `${t.player} (${t.position})`, manager_name: t.manager_name, pts: t.pts }))),
(r) => [ff.rbYear(r), [r.week, 'num'], r.player, r.manager_name, [ff.n2(r.pts), 'num']]);

// ---- tabs, links, print ----
ff.openTab = (id, link) => {
  document.querySelectorAll('.ff-sec').forEach((s) => { s.hidden = s.id !== id; });
  document.querySelectorAll('.ff-tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === id)));
  if (link) dash.setLink(id);
};
document.querySelectorAll('.ff-tab').forEach((b) => b.addEventListener('click', () => ff.openTab(b.dataset.tab, true)));
{
  const h = decodeURIComponent((location.hash || '').slice(1));
  const target = h && document.getElementById(h);
  const sec = target && target.closest('.ff-sec');
  if (sec) ff.openTab(sec.id, false);
}
let ffPrintPrev = null;
window.addEventListener('beforeprint', () => {
  if (ffPrintPrev) return;
  ffPrintPrev = [...document.querySelectorAll('.ff-sec')].map((s) => s.hidden);
  document.querySelectorAll('.ff-sec').forEach((s) => { s.hidden = false; });
});
window.addEventListener('afterprint', () => {
  if (!ffPrintPrev) return;
  document.querySelectorAll('.ff-sec').forEach((s, i) => { s.hidden = ffPrintPrev[i] ?? s.hidden; });
  ffPrintPrev = null;
});

// ---------- winning and losing scores: most in a loss, fewest in a win, most in a win ----------
dash.calc('wl_games', {
  title: 'Every game with a score',
  description: 'One row per team per game, every season with game-by-game scores (2026 on, from ESPN): regular season, playoffs and consolation, each playoff week on its own.',
  inputs: ['games_history', 'games_2026'],
  fn: (hist, cur) => [
    ...hist.filter((g) => g.year !== FF_META.season),
    ...cur.map((g) => ({ ...g, year: FF_META.season, id: `${FF_META.season}|${g.id}` })),
  ].filter((g) => g.result === 'W' || g.result === 'L').map((g) => ({
    id: g.id, year: g.year, week: g.week, manager: g.manager, manager_name: g.manager_name, opp_name: g.opp_name,
    pts: g.pts, opp_pts: g.opp_pts, result: g.result, playoff: !!g.playoff, bracket: g.bracket || null,
  })),
});
ff.wlSeason = () => {  // null = all seasons (the default)
  const y = Number(ff.param('wls', 0));
  return ff.rows('wl_games').some((g) => g.year === y) ? y : null;
};
ff.wlRows = () => { const t = ff.param('wlt', ''); return ff.rows('wl_games').filter((g) => !t || g.manager === t); };
ff.WL = {
  hiL: (rs) => rs.filter((g) => g.result === 'L').sort((a, b) => b.pts - a.pts),
  loW: (rs) => rs.filter((g) => g.result === 'W').sort((a, b) => a.pts - b.pts),
  hiW: (rs) => rs.filter((g) => g.result === 'W').sort((a, b) => b.pts - a.pts),
};
ff.wlWk = (g) => `Wk ${g.week}${g.playoff ? (g.bracket === 'Championship' ? ' · playoffs' : ' · consolation') : ''}`;
dash.draw('wl-season', (sel) => {
  if (ff.state(['wl_games']) !== 'ok') return;
  const ys = [...new Set(ff.rows('wl_games').map((g) => g.year))].sort((a, b) => b - a);
  sel.replaceChildren(new Option('All seasons', ''), ...ys.map((y) => new Option(String(y), String(y))));
  sel.value = ff.wlSeason() ? String(ff.wlSeason()) : '';
  sel.onchange = () => dash.setParams({ wls: sel.value ? Number(sel.value) : null });
  document.querySelectorAll('.ff-wl-yr').forEach((el) => { el.hidden = !ff.wlSeason(); });
});
dash.draw('wl-team', (sel) => {
  if (ff.state(['wl_games']) !== 'ok') return;
  const ms = new Map(ff.rows('wl_games').map((g) => [g.manager, g.manager_name]));
  sel.replaceChildren(new Option('All teams', ''), ...[...ms].sort((a, b) => a[1].localeCompare(b[1])).map(([m, n]) => new Option(n, m)));
  sel.value = ff.param('wlt', '');
  sel.onchange = () => dash.setParams({ wlt: sel.value || null });
});
for (const [k, fn] of Object.entries(ff.WL)) {
  const line = (g, i, withYear) => {
    const tr = ff.tr([g.id], [[i + 1, 'num'], g.manager_name, [ff.n2(g.pts), 'num']]);
    const sub = document.createElement('div');
    sub.className = 'ff-wl-sub';
    sub.textContent = `vs ${g.opp_name} ${ff.n2(g.opp_pts)} · ${withYear ? `${g.year} ` : ''}${ff.wlWk(g)}`;
    tr.children[1].append(sub);
    return tr;
  };
  dash.draw(`wl-all-${k}`, (tb) => ff.body(tb, ['wl_games'], () => fn(ff.wlRows()).slice(0, 5).map((g, i) => line(g, i, true))));
  dash.draw(`wl-yr-${k}`, (tb) => ff.body(tb, ['wl_games'], () => (ff.wlSeason() ? fn(ff.wlRows().filter((g) => g.year === ff.wlSeason())).slice(0, 3).map((g, i) => line(g, i, false)) : [])));
}
for (const id of ['wl-yr-h1', 'wl-yr-h2', 'wl-yr-h3']) dash.draw(id, (el) => ff.text(el, ['wl_games'], () => (ff.wlSeason() ? `${ff.wlSeason()} season` : '')));
dash.draw('wl-wk-col', (el) => { el.textContent = ff.wlSeason() ? 'Wk' : 'Season'; });
dash.draw('wl-wk-h', (el) => ff.text(el, ['wl_games'], () => {
  const t = ff.param('wlt', '');
  const who = t ? ff.rows('wl_games').find((g) => g.manager === t)?.manager_name : null;
  return `${ff.wlSeason() ? `Week by week, ${ff.wlSeason()}` : 'Season by season'}${who ? ` · ${who}` : ''}`;
}));
dash.draw('wl-weeks', (tb) => ff.body(tb, ['wl_games'], () => {
  const yr = ff.wlSeason();
  const cellY = (g) => (g ? `${g.manager_name} ${ff.n2(g.pts)} (vs ${g.opp_name} ${ff.n2(g.opp_pts)}, ${ff.wlWk(g)})` : null);
  if (!yr) {  // all seasons: the #1 of each season
    const ys = [...new Set(ff.rows('wl_games').map((g) => g.year))].sort((a, b) => b - a);
    return ys.map((y) => {
      const s = ff.wlRows().filter((g) => g.year === y);
      return ff.tr([`season|${y}`], [[y, 'num'], cellY(ff.WL.hiL(s)[0]), cellY(ff.WL.loW(s)[0]), cellY(ff.WL.hiW(s)[0])]);
    });
  }
  const rs = ff.wlRows().filter((g) => g.year === yr);
  const weeks = [...new Set(ff.rows('wl_games').filter((g) => g.year === yr).map((g) => g.week))].sort((a, b) => a - b);
  const cell = (g) => (g ? `${g.manager_name} ${ff.n2(g.pts)} (vs ${g.opp_name} ${ff.n2(g.opp_pts)})` : null);
  return weeks.map((w) => {
    const wk = rs.filter((g) => g.week === w);
    const po = ff.rows('wl_games').find((g) => g.year === yr && g.week === w && g.playoff);
    return ff.tr([`${yr}|${w}`], [[po ? `${w} (PO)` : w, 'num'], cell(ff.WL.hiL(wk)[0]), cell(ff.WL.loW(wk)[0]), cell(ff.WL.hiW(wk)[0])]);
  });
}));

// ---------- weekly updates: the commissioner's messages, by year, newest or oldest first ----------
dash.draw('upd-year', (sel) => {
  if (dash.data('updates').status !== 'ok') return;
  const ys = [...new Set(ff.updPosts().map((p) => p.season))].sort((a, b) => b - a);
  sel.replaceChildren(new Option('All years', ''), ...ys.map((y) => new Option(String(y), String(y))));
  sel.value = ys.includes(Number(ff.param('updy', 0))) ? String(ff.param('updy')) : '';
  sel.onchange = () => dash.setParams({ updy: sel.value ? Number(sel.value) : null });
});
dash.draw('upd-order', (sel) => {
  sel.replaceChildren(new Option('Newest first', 'new'), new Option('Oldest first', 'old'));
  sel.value = ff.param('updo', 'new') === 'old' ? 'old' : 'new';
  sel.onchange = () => dash.setParams({ updo: sel.value === 'old' ? 'old' : null });
});
ff.updImg = (p, name) => (p.images || {})[name] || null;
// the imported messages plus posts written with the New post form (a post with the same id replaces the old one)
ff.updPosts = () => {
  const m = new Map();
  for (const p of ff.rows('updates')) m.set(p.id, p);
  const extra = dash.data('posts');
  if (extra.status === 'ok' && Array.isArray(extra.data)) for (const p of extra.data) m.set(p.id, p);
  return [...m.values()];
};
dash.draw('upd-list', (el) => {
  if (dash.data('updates').status !== 'ok') return;
  const yr = Number(ff.param('updy', 0));
  const dir = ff.param('updo', 'new') === 'old' ? -1 : 1;
  const posts = ff.updPosts().filter((p) => !yr || p.season === yr)
    .sort((a, b) => dir * ((b.season - a.season) || ((b.week ?? 0) - (a.week ?? 0))));
  const fmt = (d) => { try { return new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); } catch { return d; } };
  const label = /^([A-Z0-9][A-Z0-9 &'().\/–-]*[A-Z0-9)])(?=:|$| \()/;  // all-caps lead-in: "CHAMPIONSHIP:", "QB:"
  const inline = (parent, text) => {  // **bold** and links
    for (const part of text.split(/(\*\*[^*]+\*\*|https?:\/\/\S+)/)) {
      if (!part) continue;
      if (/^\*\*[^*]+\*\*$/.test(part)) { const b = document.createElement('strong'); b.textContent = part.slice(2, -2); parent.append(b); }
      else if (/^https?:\/\//.test(part)) {
        const a = document.createElement('a'); a.href = part; a.target = '_blank'; a.rel = 'noopener';
        let host = part; try { const u = new URL(part); host = u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? '/…' : ''); } catch {}
        a.textContent = host; parent.append(a);
      } else parent.append(part);
    }
  };
  el.replaceChildren(...posts.map((p, i) => {
    const d = document.createElement('details');
    d.open = i === 0;
    const s = document.createElement('summary');
    const t = document.createElement('span'); t.className = 'ff-upd-t';
    t.textContent = `${p.week ? `Week ${p.week}` : 'Preseason'}: ${p.title}`;
    const dt = document.createElement('span'); dt.className = 'ff-upd-d'; dt.textContent = p.date ? fmt(p.date) : String(p.season);
    s.append(t, dt);
    const b = document.createElement('div'); b.className = 'ff-upd-b';
    const lines = (p.body || '').split('\n');
    lines.forEach((line, j) => {
      const im = line.match(/^\[\[img:(\w+)\]\]$/);
      const pic = line.trim().match(/^https?:\/\/\S+\.(png|jpe?g|gif|webp)(\?\S*)?$/i);
      if (pic) { const img = document.createElement('img'); img.src = line.trim(); img.alt = ''; img.loading = 'lazy'; img.className = 'ff-upd-img'; b.append(img); return; }
      if (im) {
        const src = ff.updImg(p, im[1]);
        if (src) { const img = document.createElement('img'); img.src = src; img.alt = ''; img.loading = 'lazy'; img.className = 'ff-upd-img'; b.append(img); }
        return;
      }
      const m = line.match(label);
      if (m && (/[A-Z]{2}/.test(m[1]) || (m[1] === 'K' && line[1] === ':'))) { const st = document.createElement('strong'); st.textContent = m[1]; b.append(st); inline(b, line.slice(m[1].length)); }
      else inline(b, line);
      if (j < lines.length - 1) b.append('\n');
    });
    d.append(s, b);
    return d;
  }));
});

// New post: builds a post file and opens GitHub's new-file page for the repo with it filled in
ff.REPO = 'Sawyersmith18/barrington-ff';
dash.draw('upd-compose', {
  mount(el) {
    const mk = (tag, props = {}, kids = []) => { const e = document.createElement(tag); Object.assign(e, props); e.append(...kids); return e; };
    const field = (text, input, cls) => mk('label', { className: cls || '' }, [text, input]);
    const title = mk('input', { type: 'text', placeholder: 'e.g. Week 17 recap' });
    const season = mk('input', { type: 'number', value: String(FF_META.season || new Date().getFullYear()), min: '2010', max: '2100' });
    const week = mk('select');
    week.append(new Option('Preseason', '0'));
    for (let w = 1; w <= 18; w += 1) week.append(new Option(`Week ${w}`, String(w)));
    week.value = String(Math.min(18, FF_META.last_week || FF_META.week || 0));
    const today = new Date(); const iso = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const date = mk('input', { type: 'date', value: iso });
    const msg = mk('textarea', { placeholder: 'Paste or write the message here' });
    const status = mk('span', { className: 'ff-cf-status' });
    const go = mk('button', { type: 'button', textContent: 'Publish' });
    el.append(mk('div', { className: 'ff-cf' }, [field('Title', title, 'ff-cf-title'), field('Year', season), field('Week', week), field('Date', date)]),
      mk('div', { className: 'ff-cf-msg' }, [field('Message', msg)]), mk('div', { className: 'ff-cf-go' }, [go, status]));
    go.onclick = () => {
      const body = msg.value.trim();
      if (!body) { status.textContent = 'Write a message first.'; return; }
      const yr = Number(season.value) || FF_META.season; const wk = Number(week.value) || 0;
      const t = (title.value.trim() || (wk ? 'Recap' : 'Preseason update')).replace(/[\r\n]+/g, ' ');
      const slug = t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'post';
      const name = `${yr}-w${String(wk).padStart(2, '0')}-${slug}.md`;
      const file = `---\ntitle: ${t}\nseason: ${yr}\nweek: ${wk}\ndate: ${date.value || iso}\n---\n${body}\n`;
      let url = `https://github.com/${ff.REPO}/new/main/data/posts?filename=${encodeURIComponent(name)}`;
      const filled = url.length + encodeURIComponent(file).length < 7000;
      if (filled) url += `&value=${encodeURIComponent(file)}`;
      let copied = false;
      try { navigator.clipboard.writeText(file).then(() => { copied = true; }, () => {}); } catch {}
      let opened = null;
      try { opened = window.open(url, '_blank', 'noopener'); } catch {}
      status.replaceChildren(filled ? 'GitHub opened with your post filled in. Tap Commit changes there. ' : 'Your post is long, so it was copied: paste it into the big box on GitHub, then tap Commit changes. ',
        mk('a', { href: url, target: '_blank', rel: 'noopener', textContent: opened ? 'Open it again' : 'Open GitHub' }));
      void copied;
    };
    return null;
  },
});

// ---------- best seasons: each manager's peak year, ranked ----------
ff.BS_RANK = { finish: 'Finish, then points', points: 'Points', winpct: 'Win %' };
ff.bsRank = () => (ff.BS_RANK[ff.param('bsr', 'finish')] ? ff.param('bsr', 'finish') : 'finish');
dash.draw('bs-rank', (sel) => {
  sel.replaceChildren(...Object.entries(ff.BS_RANK).map(([k, v]) => new Option(v, k)));
  sel.value = ff.bsRank();
  sel.onchange = () => dash.setParams({ bsr: sel.value === 'finish' ? null : sel.value, bso: null });
});
dash.draw('bs-who', (sel) => {
  sel.replaceChildren(new Option('Current managers', 'current'), new Option('Everyone (with former managers)', 'all'));
  sel.value = ff.param('bsw', 'current') === 'all' ? 'all' : 'current';
  sel.onchange = () => dash.setParams({ bsw: sel.value === 'all' ? 'all' : null, bso: null });
});
dash.draw('bs-note', (el) => {
  el.textContent = {
    finish: 'Each manager’s best season: best finish, with most points as the tiebreaker. Managers are ranked the same way.',
    points: 'Each manager’s highest-scoring season, ranked by points.',
    winpct: 'Each manager’s best regular-season record, with most points as the tiebreaker.',
  }[ff.bsRank()];
});
// a season still being played: finish so far, from where the final and the 3rd-place game stand
ff.bsLive = () => {
  const out = {};
  const pr = dash.data('predictions'); const gm = dash.data('games_2026');
  if (pr.status !== 'ok' || gm.status !== 'ok') return out;
  const preds = pr.data.filter((p) => p.bracket === 'Championship');
  if (!preds.length) return out;
  const wk = preds[0].week;
  const prevWk = Math.max(0, ...gm.data.filter((g) => g.bracket === 'Championship' && g.week < wk - (preds[0].leg ? preds[0].leg - 1 : 0)).map((g) => g.week));
  const wonPrev = new Set(gm.data.filter((g) => g.week === prevWk && g.bracket === 'Championship' && g.result === 'W').map((g) => g.manager));
  for (const p of preds) {
    const final = wonPrev.has(p.manager) && wonPrev.has(p.opp);
    const lead = (p.carry ?? 0) - (p.opp_carry ?? 0);
    const ahead = lead > 0 || (lead === 0 && p.p_win >= 0.5);
    out[p.manager] = {
      place: final ? (ahead ? 1 : 2) : (ahead ? 3 : 4),
      label: `${final ? 'In the final' : 'In the 3rd-place game'}, ${lead === 0 ? 'tied' : `${ahead ? 'leads' : 'trails'} by ${ff.n2(Math.abs(lead))}`}`,
    };
  }
  return out;
};
ff.bsPlace = (n) => ({ 1: 'Champion', 2: 'Runner-up', 3: '3rd place' }[n] || (n ? `${n}th place` : '—'));
ff.bsPicks = (n) => ({ 1: '🏆 ', 2: '🥈 ', 3: '🥉 ' }[n] || '');
ff.bsList = () => {
  const live = ff.bsLive();
  const who = ff.param('bsw', 'current') === 'all';
  const cur = new Set(ff.rows('managers').filter((m) => m.status === 'current').map((m) => m.manager));
  const rank = ff.bsRank();
  const rows = ff.rows('seasons').map((s) => {
    const lv = s.in_progress ? live[s.manager] : null;
    return { ...s, place: s.in_progress ? (lv ? lv.place : null) : s.final_place, liveLabel: lv ? lv.label : null };
  }).filter((s) => (who || cur.has(s.manager)) && s.wins + s.losses > 0);
  const key = {
    finish: (s) => [s.place ?? 99, -(s.pf ?? -1)],
    points: (s) => [s.pf == null ? 1 : 0, -(s.pf ?? 0)],
    winpct: (s) => [-(s.wins / Math.max(1, s.wins + s.losses + (s.ties || 0))), -(s.pf ?? -1)],
  }[rank];
  const cmp = (a, b) => { const x = key(a); const y = key(b); return x[0] - y[0] || x[1] - y[1]; };
  const best = new Map();
  for (const s of rows) {
    if (rank === 'finish' && s.place == null) continue;
    const b = best.get(s.manager);
    if (!b || cmp(s, b) < 0) best.set(s.manager, s);
  }
  return [...best.values()].sort(cmp);
};
dash.draw('bs-rows', (tb) => {
  if (ff.state(['seasons', 'managers', 'draft_picks', 'players_2026']) !== 'ok') { tb.replaceChildren(); return; }
  const open = ff.param('bso', '');
  const list = ff.bsList();
  const out = [];
  list.forEach((s, i) => {
    const id = `${s.year}|${s.manager}`;
    const finish = s.liveLabel ? `${s.liveLabel} (in progress)` : (s.in_progress ? 'Season in progress' : `${ff.bsPicks(s.place)}${ff.bsPlace(s.place)}`);
    const tr = ff.tr([id], [[i + 1, 'num'], s.manager_name, `${s.year} · ${s.team}`, [finish, 'ff-bs-badge'],
      [`${s.wins}-${s.losses}${s.ties ? `-${s.ties}` : ''}`, 'num'], [s.pf == null ? '—' : `${ff.n2(s.pf)}${s.in_progress ? '*' : ''}`, 'num']]);
    tr.className = 'ff-bs-row';
    const sub = document.createElement('span'); sub.className = 'ff-wl-sub ff-bs-m';  // season and record under the name on phones
    sub.textContent = `${s.year} · ${s.team} · ${s.wins}-${s.losses}${s.ties ? `-${s.ties}` : ''}`;
    tr.children[1].append(sub);
    tr.tabIndex = 0;
    tr.setAttribute('aria-expanded', String(open === id));
    const toggle = () => dash.setParams({ bso: open === id ? null : id });
    tr.onclick = toggle;
    tr.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } };
    out.push(tr);
    if (open !== id) return;
    const det = document.createElement('tr'); det.className = 'ff-bs-detail';
    const td = document.createElement('td'); td.colSpan = 6;
    const src = document.createElement('p'); src.className = 'ff-bs-src';
    const grid = document.createElement('div'); grid.className = 'ff-bs-roster';
    const groups = [['QB', ['QB']], ['RB', ['RB']], ['WR', ['WR']], ['TE', ['TE']], ['K', ['K']], ['DEF', ['DEF', 'DST', 'D/ST']]];
    const add = (label, items) => {
      if (!items.length) return;
      const b = document.createElement('b'); b.textContent = label;
      const span = document.createElement('span');
      items.forEach((it, k) => { if (k) span.append(', '); const e = document.createElement('span'); e.textContent = it.text; if (it.top) e.className = 'ff-bs-top'; span.append(e); });
      grid.append(b, span);
    };
    const season = ff.rows('players_2026').length && s.year === FF_META.season;
    if (season) {
      const ps = ff.rows('players_2026').filter((p) => p.manager === s.manager && (p.start_games > 0 || p.bench_games > 0));
      const top = new Set([...ps].sort((a, b) => b.start_pts - a.start_pts).slice(0, 3).map((p) => p.player));
      src.textContent = `${s.year} season roster from ESPN: points as a starter, with the top three scorers in bold.`;
      for (const [g, pos] of groups) add(g, ps.filter((p) => pos.includes(p.position)).sort((a, b) => b.start_pts - a.start_pts)
        .map((p) => ({ text: `${p.player} ${ff.n2(p.start_pts)}`, top: top.has(p.player) })));
    } else {
      const ps = ff.rows('draft_picks').filter((p) => p.year === s.year && p.manager === s.manager).sort((a, b) => a.overall - b.overall);
      src.textContent = ps.length ? `Draft-day roster, ${s.year}, in draft order.` : `No draft on file for ${s.year}.`;
      for (const [g, pos] of groups) add(g, ps.filter((p) => pos.includes(p.position)).map((p) => ({ text: p.player })));
    }
    td.append(src, grid); det.append(td); out.push(det);
  });
  tb.replaceChildren(...out);
});
