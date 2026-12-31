// Win-probability section of the current-season tab (data written by scripts/update.py).
const ffPct = (p) => (p == null ? null : `${Math.round(p * 100)}%`);
const ffModel = () => ff.rows('model')[0] || {};

dash.draw('pred-week', (el) => ff.text(el, ['predictions'], () => (ff.rows('predictions')[0] || {}).week));
dash.onData(() => {
  const wrap = document.getElementById('pred-wrap');
  if (wrap && dash.data('predictions').status === 'ok') wrap.hidden = !ff.rows('predictions').length;
  const hist = document.getElementById('pred-hist-wrap');
  if (hist && dash.data('backtest').status === 'ok') hist.hidden = !ff.rows('backtest').length;
});
dash.draw('pred-carry-note', (el) => {
  if (dash.data('predictions').status !== 'ok') return;
  const r = ff.rows('predictions').find((x) => x.carry != null);
  el.hidden = !r;
  if (r) el.textContent = `The final round is a two-week matchup (Weeks ${r.week - r.leg + 1}–${r.week - r.leg + r.legs}). The odds are each team's chance to win the whole matchup, counting the points it has already banked; Proj. is this week only.`;
});
dash.draw('pred-games', (tb) => {
  ff.body(tb, ['predictions'], () => {
    const rows = ff.rows('predictions');
    const games = [...new Set(rows.map((r) => r.matchup))];
    return games.map((g) => {
      const [a, b] = rows.filter((r) => r.matchup === g).sort((x, y) => (y.home ? 1 : 0) - (x.home ? 1 : 0));
      const tr = document.createElement('tr');
      tr.dataset.key = encodeURIComponent(g);
      const cell = (txt, cls) => { const td = document.createElement('td'); td.textContent = txt == null ? '—' : String(txt); if (cls) td.className = cls; tr.append(td); return td; };
      const banked = (td, r) => {  // two-week matchup: points already on the board
        if (r.carry == null) return;
        const sub = document.createElement('div'); sub.className = 'ff-wl-sub'; sub.textContent = `${ff.n2(r.carry)} banked`; td.append(sub);
      };
      banked(cell(a.manager_name, a.p_win >= 0.5 ? 'ff-fav' : ''), a);
      cell(ff.n2(a.proj), 'num muted');
      cell(ffPct(a.p_win), 'num ff-fav-pct');
      const bar = cell('', 'ff-bar-cell');
      const outer = document.createElement('div'); outer.className = 'ff-wpbar';
      const left = document.createElement('span'); left.style.width = `${a.p_win * 100}%`; left.className = 'l';
      const right = document.createElement('span'); right.style.width = `${b.p_win * 100}%`; right.className = 'r';
      outer.append(left, right); bar.append(outer);
      cell(ffPct(b.p_win), 'num ff-fav-pct');
      cell(ff.n2(b.proj), 'num muted');
      banked(cell(b.manager_name, b.p_win > 0.5 ? 'ff-fav' : ''), b);
      return tr;
    });
  });
});

dash.draw('pred-team', (sel) => {
  const ts = [...ff.rows('predictions')].sort((a, b) => a.manager_name.localeCompare(b.manager_name));
  sel.replaceChildren(...ts.map((t) => new Option(`${t.manager_name} (${ffPct(t.p_win)} vs ${t.opp_name})`, t.manager)));
  sel.value = ff.param('pt', 'Sawyer');
  sel.onchange = () => dash.setParams({ pt: sel.value });
});
dash.draw('pred-lineup', (tb) => ff.body(tb, ['pred_lineups'], () => {
  const m = ff.param('pt', 'Sawyer');
  return ff.rows('pred_lineups').filter((r) => r.manager === m).map((r) => ff.tr([r.id], [
    r.slot, r.player, r.position, [ff.n2(r.proj), 'num'], [r.started ? 'in ESPN lineup now' : 'on bench now', 'muted']]));
}));
dash.draw('pred-lineup-total', (el) => ff.text(el, ['predictions'], () => {
  const r = ff.rows('predictions').find((x) => x.manager === ff.param('pt', 'Sawyer'));
  return r ? ff.n2(r.proj) : null;
}));

// ---- how the model has done
dash.draw('pm-acc', (el) => ff.text(el, ['model'], () => (ffModel().games ? `${ffModel().correct} of ${ffModel().games}` : null)));
dash.draw('pm-accpct', (el) => ff.text(el, ['model'], () => ffPct(ffModel().accuracy)));
dash.draw('pm-brier', (el) => ff.text(el, ['model'], () => (ffModel().brier == null ? null : ffModel().brier.toFixed(3))));
dash.draw('pm-projfav', (el) => ff.text(el, ['model'], () => ffPct(ffModel().proj_fav_accuracy)));
dash.draw('pm-conf', (el) => ff.text(el, ['model'], () => (ffModel().confident ? `${ffModel().confident_correct} of ${ffModel().confident}` : '—')));
dash.draw('pm-sample', (el) => ff.text(el, ['model'], () => (ffModel().residual_sample ? d3.format(',')(ffModel().residual_sample) : null)));

dash.draw('pred-backtest', (tb) => ff.body(tb, ['backtest'], () => {
  const fav = ff.rows('backtest').filter((r) => r.p_win > 0.5 || (r.p_win === 0.5 && r.manager < r.opp));
  const weeks = [...new Set(fav.map((r) => r.week))].sort((a, b) => b - a);
  return weeks.map((w) => {
    const rs = fav.filter((r) => r.week === w);
    const ok = rs.filter((r) => r.correct).length;
    const upset = rs.filter((r) => !r.correct).sort((a, b) => b.p_win - a.p_win)[0];
    return ff.tr([w], [[w, 'num'], [`${ok} of ${rs.length}`, 'num'], [ffPct(d3.mean(rs, (r) => r.p_win)), 'num'],
      [upset ? `${upset.opp_name} over ${upset.manager_name} (${ffPct(1 - upset.p_win)} chance)` : 'none', 'muted']]);
  });
}));
dash.draw('pred-last', (tb) => ff.body(tb, ['backtest'], () => {
  const rows = ff.rows('backtest');
  const w = d3.max(rows, (r) => r.week);
  return rows.filter((r) => r.week === w && (r.p_win > 0.5 || (r.p_win === 0.5 && r.manager < r.opp)))
    .sort((a, b) => b.p_win - a.p_win)
    .map((r) => ff.tr([r.id], [r.manager_name, [ffPct(r.p_win), 'num'], r.opp_name, [`${ff.n2(r.pts)}–${ff.n2(r.opp_pts)}`, 'num'],
      [r.correct ? 'Favorite won' : 'Upset', r.correct ? '' : 'ff-upset']]));
}));
dash.draw('pred-last-week', (el) => ff.text(el, ['backtest'], () => d3.max(ff.rows('backtest'), (r) => r.week)));
