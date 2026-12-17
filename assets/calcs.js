// Every derived number on the page is worked out here, from the attached files.

dash.calc('alltime', {
  title: 'All-time records by manager',
  description: 'Completed seasons added up per manager. Seasons played and titles include 2010, when only the teams and the champion are on record; records, win %, points and average finish use 2011–2025. Points against skip 2025, which has no points-against figures. 2026 to date is kept apart.',
  inputs: ['seasons', 'playoff_games', 'managers'],
  fn: (seasons, games, managers) => {
    const r3 = (x) => (x == null ? null : Math.round(x * 1000) / 1000);
    const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);
    const sum = (rows, f) => rows.reduce((a, r) => a + (Number(r[f]) || 0), 0);
    const rows = managers.map((m) => {
      const id = m.manager;
      const all = seasons.filter((r) => r.manager === id && !r.in_progress);
      const rs = all.filter((r) => r.wins != null);
      const now = seasons.find((r) => r.manager === id && r.in_progress);
      const W = sum(rs, 'wins'), L = sum(rs, 'losses'), T = sum(rs, 'ties');
      const pts = rs.filter((r) => r.pf != null);
      const ptsGames = sum(pts, 'games');
      const opp = rs.filter((r) => r.pa != null);
      const oppGames = sum(opp, 'games');
      const g = games.filter((x) => x.winner === id || x.loser === id);
      const rec = (round) => [g.filter((x) => x.round === round && x.winner === id).length,
                              g.filter((x) => x.round === round && x.loser === id).length];
      const [r1w, r1l] = rec('R1'), [sfw, sfl] = rec('SF'), [fw, fl] = rec('F'), [tw, tl] = rec('3rd');
      const pow = r1w + sfw + fw, pol = r1l + sfl + fl;
      const places = rs.map((r) => r.final_place).filter((p) => p != null);
      const winPct = W + L + T ? (W + T / 2) / (W + L + T) : null;
      const poPct = pow + pol ? pow / (pow + pol) : null;
      return {
        manager: id, manager_name: m.manager_name, status: m.status,
        seasons: all.length, stat_seasons: rs.length, first_year: m.first_year, last_year: m.last_year,
        wins: rs.length ? W : null, losses: rs.length ? L : null, ties: rs.length ? T : null, win_pct: r3(winPct),
        pf: pts.length ? r2(sum(pts, 'pf')) : null, pa: opp.length ? r2(sum(opp, 'pa')) : null,
        pf_per_game: ptsGames ? r2(sum(pts, 'pf') / ptsGames) : null,
        pa_per_game: oppGames ? r2(sum(opp, 'pa') / oppGames) : null,
        titles: all.filter((r) => r.final_place === 1).length,
        runner_ups: all.filter((r) => r.final_place === 2).length,
        finals: all.filter((r) => r.final_place === 1 || r.final_place === 2).length,
        playoff_apps: all.filter((r) => r.made_playoffs).length,
        byes: rs.filter((r) => r.had_bye).length,
        r1_w: r1w, r1_l: r1l, sf_w: sfw, sf_l: sfl, f_w: fw, f_l: fl, third_w: tw, third_l: tl,
        po_w: pow, po_l: pol, po_pct: r3(poPct),
        clutch: poPct == null || winPct == null ? null : r3(poPct - winPct),
        avg_finish: places.length ? r2(places.reduce((a, b) => a + b, 0) / places.length) : null,
        best_finish: places.length ? Math.min(...places) : null,
        reg_titles: rs.filter((r) => r.reg_rank === 1).length,
        now_w: now ? now.wins : null, now_l: now ? now.losses : null,
      };
    }).filter((r) => r.seasons > 0);
    return rows.sort((a, b) => (a.status === b.status ? 0 : a.status === 'current' ? -1 : 1)
      || b.titles - a.titles || b.finals - a.finals || b.win_pct - a.win_pct);
  },
});

dash.calc('overview', {
  title: 'League headline numbers',
  description: 'Counts and leaders for the top of the page. Win % leader needs at least five seasons with records. Ties are listed together.',
  inputs: ['alltime', 'playoff_games', 'seasons'],
  fn: (alltime, games, seasons) => {
    const lead = (rows, f) => {
      const best = Math.max(...rows.map((r) => r[f] ?? -Infinity));
      return [best, rows.filter((r) => r[f] === best).map((r) => r.manager_name).join(' & ')];
    };
    const [mt, mtn] = lead(alltime, 'titles');
    const [bp, bpn] = lead(alltime.filter((r) => r.stat_seasons >= 5), 'win_pct');
    const [ap, apn] = lead(alltime, 'playoff_apps');
    const now = seasons.filter((r) => r.in_progress).sort((a, b) => b.wins - a.wins || b.pf - a.pf)[0];
    return [{
      seasons_done: new Set(seasons.filter((r) => !r.in_progress).map((r) => r.year)).size,
      champions_count: new Set(seasons.filter((r) => r.final_place === 1 && !r.in_progress).map((r) => r.manager)).size,
      most_titles: mt, most_titles_name: mtn, best_pct: bp, best_pct_name: bpn,
      most_apps: ap, most_apps_name: apn,
      leader_2026_name: now ? now.manager_name : null, leader_2026_w: now ? now.wins : null, leader_2026_l: now ? now.losses : null,
    }];
  },
});

dash.calc('seed_outcomes', {
  title: 'Results by playoff seed',
  description: 'For each seed, how often it reached the semifinals (top 4), the final (top 2) and won the title.',
  inputs: ['seasons'],
  fn: (seasons) => {
    const out = [];
    for (let s = 1; s <= 8; s++) {
      const rs = seasons.filter((r) => r.playoff_seed === s && !r.in_progress);
      if (!rs.length) continue;
      out.push({ seed: s, times: rs.length,
        semis: rs.filter((r) => r.final_place <= 4).length,
        finals: rs.filter((r) => r.final_place <= 2).length,
        titles: rs.filter((r) => r.final_place === 1).length });
    }
    return out;
  },
});

dash.calc('upsets', {
  title: 'Upsets by round',
  description: 'Share of playoff games won by the lower seed (higher seed number), by round.',
  inputs: ['playoff_games'],
  fn: (games) => [['R1', 'First round'], ['SF', 'Semifinal'], ['F', 'Championship']].map(([round, round_name]) => {
    const g = games.filter((x) => x.round === round);
    const u = g.filter((x) => x.upset).length;
    return { round, round_name, games: g.length, upsets: u, upset_pct: g.length ? Math.round((100 * u) / g.length) : null };
  }),
});

dash.calc('rivalries', {
  title: 'Playoff rivalries',
  description: 'Pairs of managers who met at least twice in the playoffs (first round, semifinal or final), with the head-to-head record.',
  inputs: ['playoff_games'],
  fn: (games) => {
    const m = new Map();
    for (const g of games.filter((x) => x.round !== '3rd')) {
      const [a, b] = [g.winner_name, g.loser_name].sort();
      const k = `${a} vs ${b}`;
      if (!m.has(k)) m.set(k, { pair: k, a, b, meetings: 0, a_wins: 0, b_wins: 0, list: [] });
      const e = m.get(k);
      e.meetings += 1;
      if (g.winner_name === a) e.a_wins += 1; else e.b_wins += 1;
      e.list.push(`${g.year} ${g.round === 'F' ? 'final' : g.round === 'SF' ? 'semi' : 'rd 1'}`);
    }
    return [...m.values()].filter((e) => e.meetings >= 2)
      .sort((x, y) => y.meetings - x.meetings || x.pair.localeCompare(y.pair))
      .map(({ list, ...e }) => ({ ...e, years: list.sort().join(', ') }));
  },
});

dash.calc('streaks', {
  title: 'Playoff streaks and title droughts',
  description: 'Longest run of playoff trips in seasons played, current run of missed playoffs, and seasons since the last title, through 2025.',
  inputs: ['seasons', 'managers'],
  fn: (seasons, managers) => managers.map((m) => {
    const all = seasons.filter((r) => r.manager === m.manager && !r.in_progress);
    const rs = all.filter((r) => r.wins != null).sort((a, b) => a.year - b.year);
    let best = 0, cur = 0, end = null;
    for (const r of rs) { cur = r.made_playoffs ? cur + 1 : 0; if (cur > best) { best = cur; end = r.year; } }
    let miss = 0;
    for (const r of [...rs].reverse()) { if (r.made_playoffs) break; miss += 1; }
    const titles = all.filter((r) => r.final_place === 1).map((r) => r.year);
    const last = titles.length ? Math.max(...titles) : null;
    return { manager: m.manager, manager_name: m.manager_name, status: m.status, seasons: rs.length,
      longest_streak: best, streak_end: end, miss_streak: miss, last_title: last,
      since_title: last == null ? null : FF_META.last_complete - last };
  }).filter((r) => r.seasons > 0)
    .sort((a, b) => (a.status === b.status ? 0 : a.status === 'current' ? -1 : 1) || b.longest_streak - a.longest_streak),
});

dash.calc('draft_slot', {
  title: 'Results by first-round draft slot',
  description: 'Seasons grouped by where the manager picked in round 1, completed seasons only.',
  inputs: ['seasons'],
  fn: (seasons) => {
    const g = new Map();
    for (const r of seasons) {
      if (r.in_progress || r.first_pick_slot == null || r.final_place == null) continue;
      if (!g.has(r.first_pick_slot)) g.set(r.first_pick_slot, []);
      g.get(r.first_pick_slot).push(r);
    }
    return [...g.entries()].sort((a, b) => a[0] - b[0]).map(([slot, rs]) => ({
      slot, seasons: rs.length, titles: rs.filter((r) => r.final_place === 1).length,
      playoff_pct: Math.round((100 * rs.filter((r) => r.made_playoffs).length) / rs.length),
      avg_finish: Math.round((100 * rs.reduce((a, r) => a + r.final_place, 0)) / rs.length) / 100,
    }));
  },
});

dash.calc('first_overall', {
  title: '#1 overall picks',
  description: 'The first pick of every draft, with where that manager finished.',
  inputs: ['draft_picks', 'seasons'],
  fn: (picks, seasons) => picks.filter((p) => p.overall === 1).sort((a, b) => a.year - b.year).map((p) => {
    const s = seasons.find((r) => r.year === p.year && r.manager === p.manager);
    return { year: p.year, manager: p.manager, manager_name: p.manager_name, player: p.player, position: p.position,
      finish: s && !s.in_progress ? s.final_place : null };
  }),
});

dash.calc('loyalty', {
  title: 'Same manager, same player',
  description: 'Times one manager drafted the same player (kickers, defenses and punters left out); four or more.',
  inputs: ['draft_picks'],
  fn: (picks) => {
    const m = new Map();
    for (const p of picks) {
      if (['K', 'DEF', 'P'].includes(p.position)) continue;
      const k = `${p.manager}|${p.player}`;
      if (!m.has(k)) m.set(k, { pair: k, manager: p.manager, manager_name: p.manager_name, player: p.player, years: [] });
      m.get(k).years.push(p.year);
    }
    return [...m.values()].filter((e) => e.years.length >= 4)
      .map((e) => ({ ...e, times: e.years.length, years: e.years.sort().join(', ') }))
      .sort((a, b) => b.times - a.times || a.manager_name.localeCompare(b.manager_name));
  },
});

dash.calc('most_drafted', {
  title: 'Most-drafted players',
  description: 'Players drafted the most times across all drafts (kickers, defenses and punters left out), top 15.',
  inputs: ['draft_picks'],
  fn: (picks) => {
    const m = new Map();
    for (const p of picks) {
      if (['K', 'DEF', 'P'].includes(p.position)) continue;
      if (!m.has(p.player)) m.set(p.player, []);
      m.get(p.player).push(p);
    }
    return [...m.entries()].map(([player, ps]) => {
      const ys = ps.map((p) => p.year);
      return { player, times: ps.length, managers: new Set(ps.map((p) => p.manager)).size,
        span: `${Math.min(...ys)}–${Math.max(...ys)}` };
    }).sort((a, b) => b.times - a.times || b.managers - a.managers || a.player.localeCompare(b.player)).slice(0, 15);
  },
});

dash.calc('r1_mix', {
  title: 'First-round picks by position',
  description: 'Count of each manager’s first-round picks by position, all drafts 2011–2026.',
  inputs: ['draft_picks', 'managers'],
  fn: (picks, managers) => managers.map((m) => {
    const ps = picks.filter((p) => p.round === 1 && p.manager === m.manager);
    const c = (pos) => ps.filter((p) => p.position === pos).length;
    return { manager: m.manager, manager_name: m.manager_name, status: m.status,
      QB: c('QB'), RB: c('RB'), WR: c('WR'), TE: c('TE'), total: ps.length };
  }).filter((r) => r.total > 0)
    .sort((a, b) => (a.status === b.status ? 0 : a.status === 'current' ? -1 : 1) || b.total - a.total),
});

dash.calc('luck', {
  title: 'Luck index by season',
  description: 'Rank in points scored minus rank in the standings, for seasons where every team’s points and rank are known (2011–2024).',
  inputs: ['seasons'],
  fn: (seasons) => {
    const out = [];
    for (const y of [...new Set(seasons.map((r) => r.year))]) {
      const rs = seasons.filter((r) => r.year === y);
      if (rs.some((r) => r.pf == null || r.reg_rank == null || r.in_progress)) continue;
      const byPf = [...rs].sort((a, b) => b.pf - a.pf);
      for (const r of rs) {
        const pfRank = byPf.indexOf(r) + 1;
        out.push({ year: y, manager: r.manager, manager_name: r.manager_name, team: r.team,
          pf_rank: pfRank, record_rank: r.reg_rank, swing: pfRank - r.reg_rank, wins: r.wins, losses: r.losses });
      }
    }
    return out;
  },
});

dash.calc('snubbed', {
  title: 'Top-3 scorers who missed out',
  description: 'Teams in the top three for points in a season that missed the playoffs or lost in the first round.',
  inputs: ['seasons'],
  fn: (seasons) => {
    const out = [];
    for (const y of [...new Set(seasons.map((r) => r.year))].sort()) {
      const rs = seasons.filter((r) => r.year === y);
      if (rs.some((r) => r.pf == null || r.in_progress)) continue;
      [...rs].sort((a, b) => b.pf - a.pf).slice(0, 3).forEach((r, i) => {
        if (r.playoff_result === 'Missed playoffs' || r.playoff_result === 'Lost first round') {
          out.push({ year: y, manager: r.manager, manager_name: r.manager_name, team: r.team, pf_rank: i + 1,
            pf: r.pf, wins: r.wins, losses: r.losses, playoff_result: r.playoff_result });
        }
      });
    }
    return out;
  },
});

dash.calc('most_pa', {
  title: 'Most points against each season',
  description: 'The team that had the most points scored against it in each completed season with full points data.',
  inputs: ['seasons'],
  fn: (seasons) => {
    const out = [];
    for (const y of [...new Set(seasons.map((r) => r.year))].sort()) {
      const rs = seasons.filter((r) => r.year === y);
      if (rs.some((r) => r.pa == null || r.in_progress)) continue;
      const r = [...rs].sort((a, b) => b.pa - a.pa)[0];
      out.push({ year: y, manager: r.manager, manager_name: r.manager_name, team: r.team, pa: r.pa,
        wins: r.wins, losses: r.losses, playoff_result: r.playoff_result });
    }
    return out;
  },
});

dash.calc('champions', {
  title: 'Champions by year',
  description: 'Each season’s champion, with the runner-up and score where known. 2010 has only the champion on record.',
  inputs: ['seasons', 'playoff_games'],
  fn: (seasons, games) => seasons.filter((r) => r.final_place === 1 && !r.in_progress).sort((a, b) => b.year - a.year).map((r) => {
    const f = games.find((g) => g.year === r.year && g.round === 'F');
    return { year: r.year, manager: r.manager, manager_name: r.manager_name, team: r.team, seed: r.playoff_seed,
      record: r.wins == null ? null : `${r.wins}-${r.losses}`, runner_up: f ? f.loser_name : null, runner_up_seed: f ? f.loser_seed : null,
      score: f ? f.winner_score : null, opp_score: f ? f.loser_score : null };
  }),
});

dash.calc('manager_players', {
  title: 'Players each manager has drafted',
  description: 'Every player each manager has drafted, how many times, and in which years and rounds (2011–2026).',
  inputs: ['draft_picks'],
  fn: (picks) => {
    const m = new Map();
    for (const p of picks) {
      const k = `${p.manager}|${p.player}`;
      if (!m.has(k)) m.set(k, { pair: k, manager: p.manager, manager_name: p.manager_name, player: p.player, position: p.position, list: [] });
      m.get(k).list.push(p);
    }
    return [...m.values()].map(({ list, ...e }) => {
      list.sort((a, b) => a.year - b.year);
      return { ...e, times: list.length, first_year: list[0].year, last_year: list[list.length - 1].year,
        best_round: Math.min(...list.map((p) => p.round)),
        years: list.map((p) => `${p.year} (rd ${p.round})`).join(', ') };
    });
  },
});
