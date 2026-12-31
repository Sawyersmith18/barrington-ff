#!/usr/bin/env python3
"""Weekly ESPN update for the Barrington league site.

Run every Tuesday morning by .github/workflows/update.yml (or by hand). It:
  1. pulls every completed week of the current ESPN season (box scores with each
     player's points and ESPN projection),
  2. rebuilds data/current/*.json (the current-season tab),
  3. updates that season's rows in seasons / formats / records / managers /
     draft_picks / playoff_games (final placements once the playoffs finish),
  4. backtests and runs the win-probability model for the next week.

Uses only the Python standard library. ESPN's league API is public for this league,
so no cookies or secrets are needed.
"""
import datetime
import json
import math
import statistics
import os
import random
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict

LEAGUE_ID = 1353592537
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
CUR = os.path.join(DATA, 'current')
MODEL = os.path.join(DATA, 'model')
API = 'https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/{season}'
POS = {1: 'QB', 2: 'RB', 3: 'WR', 4: 'TE', 5: 'K', 16: 'DST', 7: 'P'}
GROUPS = ['QB', 'RB', 'WR', 'TE', 'K', 'DST', 'P']
SLOT_NAME = {0: 'QB', 2: 'RB', 4: 'WR', 6: 'TE', 23: 'FLEX', 7: 'OP', 16: 'D/ST', 17: 'K', 18: 'P'}
BENCH_SLOTS = {20, 21}
# Which positions each lineup slot accepts (used when ESPN's eligibleSlots is missing).
SLOT_POS = {0: {'QB'}, 2: {'RB'}, 4: {'WR'}, 6: {'TE'}, 16: {'DST'}, 17: {'K'}, 18: {'P'},
            23: {'RB', 'WR', 'TE'}, 7: {'QB', 'RB', 'WR', 'TE'}}
NFL = {'Packers': 'Green Bay Packers', 'Bears': 'Chicago Bears', 'Ravens': 'Baltimore Ravens', '49ers': 'San Francisco 49ers',
       'Eagles': 'Philadelphia Eagles', 'Bills': 'Buffalo Bills', 'Steelers': 'Pittsburgh Steelers', 'Chiefs': 'Kansas City Chiefs',
       'Cowboys': 'Dallas Cowboys', 'Jets': 'New York Jets', 'Patriots': 'New England Patriots', 'Texans': 'Houston Texans',
       'Saints': 'New Orleans Saints', 'Broncos': 'Denver Broncos', 'Vikings': 'Minnesota Vikings', 'Rams': 'Los Angeles Rams',
       'Chargers': 'Los Angeles Chargers', 'Seahawks': 'Seattle Seahawks', 'Lions': 'Detroit Lions', 'Browns': 'Cleveland Browns',
       'Jaguars': 'Jacksonville Jaguars', 'Colts': 'Indianapolis Colts', 'Dolphins': 'Miami Dolphins', 'Commanders': 'Washington Commanders',
       'Buccaneers': 'Tampa Bay Buccaneers', 'Bengals': 'Cincinnati Bengals', 'Titans': 'Tennessee Titans', 'Cardinals': 'Arizona Cardinals',
       'Falcons': 'Atlanta Falcons', 'Panthers': 'Carolina Panthers', 'Raiders': 'Las Vegas Raiders', 'Giants': 'New York Giants'}
PRO_TEAM = {1: 'ATL', 2: 'BUF', 3: 'CHI', 4: 'CIN', 5: 'CLE', 6: 'DAL', 7: 'DEN', 8: 'DET', 9: 'GB', 10: 'TEN', 11: 'IND', 12: 'KC',
            13: 'LV', 14: 'LAR', 15: 'MIA', 16: 'MIN', 17: 'NE', 18: 'NO', 19: 'NYG', 20: 'NYJ', 21: 'PHI', 22: 'ARI', 23: 'PIT',
            24: 'LAC', 25: 'SF', 26: 'SEA', 27: 'TB', 28: 'WSH', 29: 'CAR', 30: 'JAX', 33: 'BAL', 34: 'HOU'}
SIMS = 20000


# ---------------------------------------------------------------- io helpers
def load(path, default=None):
    p = os.path.join(DATA, path)
    if not os.path.exists(p):
        return default
    j = json.load(open(p))
    return j['rows'] if isinstance(j, dict) and 'rows' in j else j


def save(path, obj):
    p = os.path.join(DATA, path)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w') as f:
        json.dump(obj, f, separators=(',', ':'), ensure_ascii=False)


def r2(x):
    return None if x is None else round(x + 0.0, 2)


def get(season, params, url=None):
    url = url or (API.format(season=season) + '/segments/0/leagues/%d' % LEAGUE_ID)
    full = url + '?' + urllib.parse.urlencode(params)
    headers = {'User-Agent': 'Mozilla/5.0 (barrington-ff weekly updater)', 'Accept': 'application/json'}
    if url.endswith('/players'):
        headers['X-Fantasy-Filter'] = json.dumps({'filterActive': {'value': True}})
    err = None
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(full, headers=headers), timeout=90) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 403, 404):
                raise
            err = e
        except Exception as e:  # network hiccup
            err = e
        time.sleep(5 * (attempt + 1))
    raise err


# ---------------------------------------------------------------- lineup math
def eligible(entry, slot):
    if entry.get('eligible'):
        return slot in entry['eligible']
    return entry['pos'] in SLOT_POS.get(slot, set())


def best_lineup(entries, counts, key):
    """Highest-scoring legal lineup from a roster. counts: {slot: n}. key: 'pts' or 'proj'.
    Fills single-position slots first (top players at each), then searches every way to fill
    the flexible slots (FLEX, superflex) from what is left. Exact for this league's lineup."""
    pool = sorted(entries, key=lambda e: -(e[key] or 0))
    used, lineup = set(), []
    dedicated = [s for s in (0, 2, 4, 6, 16, 17, 18) if counts.get(s)]
    for s in dedicated:
        for _ in range(counts[s]):
            for i, e in enumerate(pool):
                if i not in used and eligible(e, s):
                    used.add(i); lineup.append((s, e)); break
    flex_slots = [s for s in counts for _ in range(counts[s]) if s not in dedicated and s not in BENCH_SLOTS and counts[s]]
    flex_slots.sort(key=lambda s: len(SLOT_POS.get(s, ())))  # most restrictive first
    rest = [i for i in range(len(pool)) if i not in used][:12]
    best = (-1e9, [])

    def search(k, taken, total, chosen):
        nonlocal best
        if k == len(flex_slots):
            if total > best[0]:
                best = (total, list(chosen))
            return
        s = flex_slots[k]
        options = [i for i in rest if i not in taken and eligible(pool[i], s)]
        if not options:
            search(k + 1, taken, total, chosen)
            return
        for i in options[:6]:
            taken.add(i); chosen.append((s, pool[i]))
            search(k + 1, taken, total + (pool[i][key] or 0), chosen)
            taken.discard(i); chosen.pop()

    search(0, set(), 0.0, [])
    lineup += best[1]
    total = sum((e[key] or 0) for _, e in lineup)
    return round(total, 2), lineup


# ---------------------------------------------------------------- ESPN pull
def reduce_entry(e, period):
    p = e['playerPoolEntry']['player']
    proj = 0.0
    for s in p.get('stats') or []:
        if s.get('statSourceId') == 1 and s.get('scoringPeriodId') == period:
            proj = s.get('appliedTotal') or 0.0
    return dict(name=p['fullName'], pos=POS.get(p.get('defaultPositionId'), str(p.get('defaultPositionId'))),
                slot=e['lineupSlotId'], pts=round(e['playerPoolEntry'].get('appliedStatTotal') or 0.0, 2),
                proj=round(proj, 2), eligible=p.get('eligibleSlots'))


def pull_roster(season, period):
    """Every team's roster and lineup for one scoring period, with actual points (for teams on a playoff bye)."""
    j = get(season, [('view', 'mRoster'), ('scoringPeriodId', period)])
    out = {}
    for t in j.get('teams', []):
        ents = []
        for e in (t.get('roster') or {}).get('entries') or []:
            p = e['playerPoolEntry']['player']
            act = proj = 0.0
            for s in p.get('stats') or []:
                if s.get('scoringPeriodId') == period and s.get('statSplitTypeId', 1) == 1:
                    if s.get('statSourceId') == 0:
                        act = s.get('appliedTotal') or 0.0
                    elif s.get('statSourceId') == 1:
                        proj = s.get('appliedTotal') or 0.0
            ents.append(dict(name=p['fullName'], pos=POS.get(p.get('defaultPositionId'), str(p.get('defaultPositionId'))),
                             slot=e['lineupSlotId'], pts=round(act, 2), proj=round(proj, 2), eligible=p.get('eligibleSlots')))
        out[t['id']] = ents
    return out


def pull_period(season, period, sp=None, legs=1):
    """One matchup period's games for one scoring period (week). In a matchup that spans several weeks
    (the final playoff round), each side's pts is that week's score and total is the matchup score so far."""
    sp = sp or period
    j = get(season, [('view', 'mMatchupScore'), ('view', 'mBoxscore'), ('scoringPeriodId', sp)])
    out = []
    for m in j.get('schedule', []):
        if m.get('matchupPeriodId') != period:
            continue
        sides = []
        for side in ('home', 'away'):
            t = m.get(side)
            if not t:
                continue
            ros = (t.get('rosterForCurrentScoringPeriod') or {}).get('entries') or []
            ents = [reduce_entry(e, sp) for e in ros]
            total = round(t.get('totalPoints') or 0.0, 2)
            if legs > 1:
                by = t.get('pointsByScoringPeriod') or {}
                pts = by.get(str(sp))
                if pts is None:
                    pts = sum(e['pts'] for e in ents if e['slot'] not in BENCH_SLOTS)
                pts = round(pts, 2)
            else:
                pts = total
            sides.append(dict(team=t['teamId'], pts=pts, total=total, entries=ents))
        out.append(dict(winner=m.get('winner'), tier=m.get('playoffTierType'), sides=sides))
    return out


# ---------------------------------------------------------------- the model
def tercile_cuts(vals):
    v = sorted(vals)
    if len(v) < 9:
        return (float('inf'), float('inf'))
    return (v[len(v) // 3], v[2 * len(v) // 3])


class ResidualModel:
    """Projection misses (actual - ESPN projection) by position and projection range."""

    def __init__(self, rows):
        # rows: dicts with pos, proj, pts (rostered players with a real projection)
        self.cuts, self.pool = {}, defaultdict(list)
        by_pos = defaultdict(list)
        for r in rows:
            if r['proj'] and r['proj'] > 0.5:
                by_pos[r['pos']].append(r)
        allres = [r['pts'] - r['proj'] for rs in by_pos.values() for r in rs]
        self.fallback = allres or [-8.0, -4.0, 0.0, 4.0, 8.0]
        for pos, rs in by_pos.items():
            self.cuts[pos] = tercile_cuts([r['proj'] for r in rs])
            for r in rs:
                self.pool[(pos, self.bin(pos, r['proj']))].append(r['pts'] - r['proj'])
        self.n = sum(len(v) for v in self.pool.values())

    def bin(self, pos, proj):
        a, b = self.cuts.get(pos, (float('inf'), float('inf')))
        return 0 if proj < a else (1 if proj < b else 2)

    def residuals(self, pos, proj):
        rs = self.pool.get((pos, self.bin(pos, proj)))
        if not rs or len(rs) < 15:
            rs = [x for k, v in self.pool.items() if k[0] == pos for x in v] or self.fallback
        return rs


def win_prob(model, lineup_a, lineup_b, rng, sims=SIMS, lead=0.0):
    """Share of simulations where lineup A outscores lineup B (A starting `lead` points ahead)."""
    pa = [(e['proj'], model.residuals(e['pos'], e['proj'])) for e in lineup_a]
    pb = [(e['proj'], model.residuals(e['pos'], e['proj'])) for e in lineup_b]
    wins = 0.0
    ch = rng.choice
    for _ in range(sims):
        a = lead + sum(p + ch(rs) for p, rs in pa)
        b = sum(p + ch(rs) for p, rs in pb)
        wins += 1.0 if a > b else (0.5 if a == b else 0.0)
    return wins / sims


def logit(p):
    p = min(max(p, 1e-4), 1 - 1e-4)
    return math.log(p / (1 - p))


def fit_platt(ps, ys, l2=1.0):
    """Logistic calibration y ~ a + b*logit(p), shrunk toward (a=0, b=1)."""
    a, b = 0.0, 1.0
    xs = [logit(p) for p in ps]
    for _ in range(2000):
        ga = gb = 0.0
        for x, y in zip(xs, ys):
            q = 1 / (1 + math.exp(-(a + b * x)))
            ga += q - y
            gb += (q - y) * x
        ga += l2 * a
        gb += l2 * (b - 1)
        a -= 0.01 * ga / len(xs) * 10
        b -= 0.01 * gb / len(xs) * 10
    return a, min(max(b, 0.5), 1.5)


def win_prob_banked(model, lineup_a, lineup_b, rng, lead, cal, sims=SIMS):
    """Chance A wins a multi-week matchup it leads by `lead` with one week to play. The calibration
    shrinks only this week's projected edge (what the backtest says is overstated), never the banked points:
    this week's margin is taken as normal with the simulated spread and a mean matching the calibrated
    one-week win chance."""
    pa = [(e['proj'], model.residuals(e['pos'], e['proj'])) for e in lineup_a]
    pb = [(e['proj'], model.residuals(e['pos'], e['proj'])) for e in lineup_b]
    ch = rng.choice
    d = [sum(p + ch(rs) for p, rs in pa) - sum(p + ch(rs) for p, rs in pb) for _ in range(sims)]
    p1 = calibrate(min(max(sum(1.0 if x > 0 else (0.5 if x == 0 else 0.0) for x in d) / sims, 1e-4), 1 - 1e-4), cal)
    sd = statistics.pstdev(d) or 1.0
    nd = statistics.NormalDist()
    mu = sd * nd.inv_cdf(min(max(p1, 1e-4), 1 - 1e-4))
    return nd.cdf((lead + mu) / sd)


def calibrate(p, cal):
    a, b = cal
    return 1 / (1 + math.exp(-(a + b * logit(p))))


# ---------------------------------------------------------------- main build
def main():
    today = datetime.date.today()
    season = int(os.environ.get('SEASON') or (today.year if today.month >= 8 else today.year - 1))
    try:
        lg = get(season, [('view', 'mSettings'), ('view', 'mTeam'), ('view', 'mStatus'), ('view', 'mDraftDetail')])
    except urllib.error.HTTPError as e:
        print(f'ESPN has no {season} season for this league yet ({e.code}); nothing to update.')
        return 0
    sched = get(season, [('view', 'mMatchup')]).get('schedule', [])
    ss = lg['settings']['scheduleSettings']
    reg_weeks = ss['matchupPeriodCount']
    playoff_teams = ss.get('playoffTeamCount') or 6
    divisions = {d['id']: d['name'] for d in ss.get('divisions', [])}
    counts = {int(k): v for k, v in lg['settings']['rosterSettings']['lineupSlotCounts'].items() if v and int(k) not in BENCH_SLOTS}
    final_period = (lg.get('status') or {}).get('finalScoringPeriod') or reg_weeks
    # league rules the playoff picture depends on (seeding, tiebreakers, divisions)
    save('current/league.json', dict(season=season, schedule={k: v for k, v in ss.items() if k != 'matchupPeriods'},
                                     scoring_type=(lg['settings'].get('scoringSettings') or {}).get('scoringType'),
                                     playoff_matchup_tiebreaker=(lg['settings'].get('scoringSettings') or {}).get('playoffMatchupTieRule'),
                                     matchup_tiebreaker=(lg['settings'].get('scoringSettings') or {}).get('matchupTieRule')))

    # --- who is who
    tmap = {int(k): v for k, v in (load('espn_teams.json', {}) or {}).items()}
    managers = load('managers.json', [])
    mname = {m['manager']: m['manager_name'] for m in managers}
    members = {m['id']: m for m in lg.get('members', [])}
    for t in lg['teams']:
        if t['id'] not in tmap:  # a new team in the league: add its owner as a manager
            owner = members.get(t.get('primaryOwner'), {})
            base = (owner.get('firstName') or f'Team{t["id"]}').strip()
            key = ''.join(ch for ch in base if ch.isalnum()) or f'Team{t["id"]}'
            while key in mname:
                key += str(t['id'])
            tmap[t['id']] = key
            mname[key] = base
            managers.append(dict(manager=key, manager_name=base, status='current', note='', first_year=season,
                                 last_year=season, team_names=t.get('name') or ''))
    teams = {t['id']: t for t in lg['teams']}
    M = lambda tid: tmap[tid]
    tname = lambda tid: (teams[tid].get('name') or f"{teams[tid].get('location', '')} {teams[tid].get('nickname', '')}").strip()

    # --- every week until the first one that is not finished. done/upcoming are keyed by NFL week
    # (scoring period); a matchup that spans two weeks (the final playoff round) counts each week on its own,
    # with the week's winner decided by that week's points and the matchup score carried along.
    legs_of = {int(k): v for k, v in (ss.get('matchupPeriods') or {}).items()}
    cur_sp = lg.get('scoringPeriodId') or (lg.get('status') or {}).get('currentMatchupPeriod') or 0
    done, upcoming = {}, None
    for period in range(1, final_period + 1):
        legs = legs_of.get(period, [period])
        stop = False
        carry = defaultdict(float)  # matchup points from earlier weeks of this matchup
        for i, sp in enumerate(legs):
            ms = pull_period(season, period, sp, len(legs))
            real = [m for m in ms if len(m['sides']) == 2]
            if not real:
                stop = True
                break
            for m in real:
                m.update(leg=i + 1, legs=len(legs), carry={s['team']: r2(carry[s['team']]) for s in m['sides']})
            if len(legs) == 1:
                finished = all(m['winner'] not in (None, 'UNDECIDED') for m in real)
            else:
                finished = sp < cur_sp or (i == len(legs) - 1 and all(m['winner'] not in (None, 'UNDECIDED') for m in real))
            if not finished:
                upcoming = (sp, real)
                stop = True
                break
            done[sp] = real
            for m in real:
                for sd in m['sides']:
                    carry[sd['team']] += sd['pts']
        if stop:
            break
    reg_done = sorted(w for w in done if w <= reg_weeks)
    all_done = sorted(done)
    n_done = len(reg_done)
    last_week = all_done[-1] if all_done else 0
    # playoff weeks: teams on a bye have no matchup, so take their players' points from that week's rosters
    bye_rosters = {}
    for w in all_done:
        if w <= reg_weeks:
            continue
        playing = {s['team'] for m in done[w] for s in m['sides']}
        missing = [t for t in tmap if t not in playing]
        if missing:
            try:
                ros = pull_roster(season, w)
                bye_rosters[w] = {t: ros.get(t, []) for t in missing}
            except Exception as e:
                print('bye rosters skipped for week', w, e)
    print(f'{season}: {n_done} completed regular-season weeks; upcoming period: {upcoming[0] if upcoming else None}')

    # --- draft picks for this season (adds them once, the first run after the draft)
    picks = load('draft_picks.json', [])
    if not any(p['year'] == season for p in picks) and (lg.get('draftDetail') or {}).get('drafted'):
        try:
            pl = get(season, [('scoringPeriodId', 0), ('view', 'players_wl')], url=API.format(season=season) + '/players')
            info = {p['id']: p for p in pl}
            for d in sorted(lg['draftDetail']['picks'], key=lambda d: d['overallPickNumber']):
                p = info.get(d['playerId'], {})
                pos = POS.get(p.get('defaultPositionId'), '?')
                name = p.get('fullName') or str(d['playerId'])
                if pos == 'DST':
                    name, pos = NFL.get(name.replace(' D/ST', ''), name), 'DEF'
                picks.append(dict(year=season, overall=d['overallPickNumber'], round=d['roundId'], pick_in_round=d['roundPickNumber'],
                                  player=name, position=pos, nfl_team=PRO_TEAM.get(p.get('proTeamId')), team=tname(d['teamId']),
                                  manager=M(d['teamId']), manager_name=mname[M(d['teamId'])]))
            save('draft_picks.json', picks)
            print('added', season, 'draft picks')
        except Exception as e:
            print('draft import skipped:', e)
    season_picks = [p for p in picks if p['year'] == season]
    canon = lambda n: NFL.get(n[:-5], n) if n.endswith(' D/ST') else n
    drafted = {(p['manager'], p['player']): p for p in season_picks}
    drafted_any = {p['player']: p for p in season_picks}

    # --- team-week rows
    games, pw, proj_rows = [], [], []
    tier_name = lambda t: None if not t or t == 'NONE' else ('Championship' if t == 'WINNERS_BRACKET' else 'Consolation')
    for w in all_done:
        for tid, ents in bye_rosters.get(w, {}).items():  # bye week: player points count, no game
            for e in ents:
                proj_rows.append(dict(week=w, manager=M(tid), player=e['name'], pos=e['pos'], started=e['slot'] not in BENCH_SLOTS,
                                      pts=e['pts'], proj=e['proj']))
                if e['slot'] not in BENCH_SLOTS:
                    pw.append(dict(id=f"{w}|{M(tid)}|{e['name']}", week=w, manager=M(tid), manager_name=mname[M(tid)], team=tname(tid),
                                   player=e['name'], position=e['pos'], pts=e['pts']))
        for m in done[w]:
            a, b = m['sides']
            for me, op in ((a, b), (b, a)):
                tid = me['team']
                st = [e for e in me['entries'] if e['slot'] not in BENCH_SLOTS]
                bn = [e for e in me['entries'] if e['slot'] in BENCH_SLOTS]
                opt, _ = best_lineup(me['entries'], counts, 'pts')
                opt = max(opt, me['pts'])
                g = dict(week=w, manager=M(tid), manager_name=mname[M(tid)], team=tname(tid), division=divisions.get(teams[tid].get('divisionId'), ''),
                         opp=M(op['team']), opp_name=mname[M(op['team'])], pts=me['pts'], opp_pts=op['pts'],
                         result='W' if me['pts'] > op['pts'] else ('L' if me['pts'] < op['pts'] else 'T'),
                         margin=r2(me['pts'] - op['pts']), optimal=r2(opt), left_on_bench=r2(opt - me['pts']),
                         bench_pts=r2(sum(e['pts'] for e in bn)), efficiency=round(me['pts'] / opt, 4) if opt else None,
                         playoff=w > reg_weeks, bracket=tier_name(m.get('tier')) if w > reg_weeks else None)
                if m.get('legs', 1) > 1:  # a multi-week matchup: which week of it, and the matchup score through this week
                    g.update(leg=m['leg'], legs=m['legs'], matchup_pts=r2(m['carry'][tid] + me['pts']),
                             matchup_opp_pts=r2(m['carry'][op['team']] + op['pts']))
                for grp in GROUPS:
                    g[grp.lower()] = r2(sum(e['pts'] for e in st if e['pos'] == grp))
                games.append(g)
                for e in me['entries']:
                    proj_rows.append(dict(week=w, manager=M(tid), player=e['name'], pos=e['pos'], started=e['slot'] not in BENCH_SLOTS,
                                          pts=e['pts'], proj=e['proj']))
                    if e['slot'] not in BENCH_SLOTS:
                        pw.append(dict(id=f"{w}|{M(tid)}|{e['name']}", week=w, manager=M(tid), manager_name=mname[M(tid)], team=tname(tid),
                                       player=e['name'], position=e['pos'], pts=e['pts']))
    for w in all_done:
        wk = [g for g in games if g['week'] == w]
        for g in wk:
            g['week_rank'] = 1 + sum(1 for x in wk if x['pts'] > g['pts'])
            g['allplay_w'] = sum(1 for x in wk if x['pts'] < g['pts'])
            g['allplay_l'] = sum(1 for x in wk if x['pts'] > g['pts'])
            g['week_high'] = g['week_rank'] == 1
            g['week_low'] = g['week_rank'] == len(wk)
    games.sort(key=lambda g: (g['week'], g['manager']))

    # --- player totals per team
    agg = {}
    for r in proj_rows:
        k = (r['manager'], r['player'])
        a = agg.setdefault(k, dict(pos=r['pos'], sp=0.0, sg=0, bp=0.0, bg=0, best=0.0, bw=None))
        if r['started']:
            a['sp'] += r['pts']; a['sg'] += 1
            if r['pts'] > a['best']:
                a['best'], a['bw'] = r['pts'], r['week']
        else:
            a['bp'] += r['pts']; a['bg'] += 1
    mteam = {M(t): tname(t) for t in teams}
    players = []
    for (m, name), a in agg.items():
        cn = canon(name)
        dp, other = drafted.get((m, cn)), drafted_any.get(cn)
        players.append(dict(manager=m, manager_name=mname[m], team=mteam.get(m, ''), player=name, position=a['pos'],
                            start_pts=r2(a['sp']), start_games=a['sg'], ppg=r2(a['sp'] / a['sg']) if a['sg'] else None,
                            bench_pts=r2(a['bp']), bench_games=a['bg'], best_week_pts=r2(a['best']), best_week=a['bw'],
                            how='Drafted' if dp else ('Drafted by ' + mname[other['manager']] if other else 'Waivers/FA'),
                            draft_round=dp['round'] if dp else None, draft_overall=dp['overall'] if dp else None))
    grp = defaultdict(list)
    for p in players:
        grp[(p['manager'], p['position'])].append(p)
    for rows in grp.values():
        for i, p in enumerate(sorted(rows, key=lambda r: -r['start_pts']), 1):
            p['team_pos_rank'] = i
    top = sorted(pw, key=lambda r: -r['pts'])[:30]
    top = [dict(id=f"{r['week']}-{r['player']}", week=r['week'], manager=r['manager'], manager_name=r['manager_name'], team=r['team'],
                player=r['player'], position=r['position'], pts=r['pts']) for r in top]
    last = reg_done[-1] if reg_done else 0
    remaining = []
    for m in sched:
        w = m.get('matchupPeriodId')
        if last < w <= reg_weeks and m.get('home') and m.get('away'):
            h, a = m['home']['teamId'], m['away']['teamId']
            remaining.append(dict(id=f'{w}-{M(h)}', week=w, manager=M(h), manager_name=mname[M(h)], opp=M(a), opp_name=mname[M(a)]))
    team_rows = [dict(manager=M(t), manager_name=mname[M(t)], team=tname(t), division=divisions.get(teams[t].get('divisionId'), ''),
                      moves=(teams[t].get('transactionCounter') or {}).get('acquisitions', 0)) for t in sorted(teams)]

    # --- checks against ESPN's own standings
    for t in teams.values():
        o = t['record']['overall']
        gs = [g for g in games if g['manager'] == M(t['id']) and not g['playoff']]
        assert sum(g['result'] == 'W' for g in gs) == o['wins'], ('wins', M(t['id']))
        assert abs(sum(g['pts'] for g in gs) - o['pointsFor']) < 0.5, ('pf', M(t['id']))

    # --- is the whole season (playoffs included) finished?
    complete = all((t.get('rankCalculatedFinal') or 0) > 0 for t in teams.values())

    # --- season rows
    seasons = [r for r in load('seasons.json', []) if r['year'] != season]
    status = {m['manager']: m.get('status', 'current') for m in managers}
    byes = 2 if playoff_teams == 6 else 0
    first_pick = {p['manager']: p for p in season_picks if p['round'] == 1}
    new_rows = []
    # ESPN's pointsFor/Against are regular season only; the season history (like NFL.com's, 2011-2025)
    # counts playoff and consolation games too, so add them on
    po_pf = {m: sum(g['pts'] for g in games if g['playoff'] and g['manager'] == m) for m in {g['manager'] for g in games}}
    po_pa = {m: sum(g['opp_pts'] for g in games if g['playoff'] and g['manager'] == m) for m in {g['manager'] for g in games}}
    for t in teams.values():
        o = dict(t['record']['overall'])
        o['pointsFor'] += po_pf.get(M(t['id']), 0)
        o['pointsAgainst'] += po_pa.get(M(t['id']), 0)
        gp = o['wins'] + o['losses'] + o.get('ties', 0)
        seed = t.get('playoffSeed') or None
        row = dict(year=season, manager=M(t['id']), manager_name=mname[M(t['id'])], team=tname(t['id']),
                   division=divisions.get(t.get('divisionId'), ''), wins=o['wins'], losses=o['losses'], ties=o.get('ties', 0), games=gp,
                   win_pct=round((o['wins'] + o.get('ties', 0) / 2) / gp, 3) if gp else None, pf=r2(o['pointsFor']), pa=r2(o['pointsAgainst']),
                   pf_per_game=r2(o['pointsFor'] / gp) if gp else None, pa_per_game=r2(o['pointsAgainst'] / gp) if gp else None,
                   reg_rank=seed, playoff_seed=None, made_playoffs=None, had_bye=None, playoff_result='In progress', final_place=None,
                   league_size=len(teams), first_pick_slot=first_pick.get(M(t['id']), {}).get('pick_in_round'),
                   first_pick_player=first_pick.get(M(t['id']), {}).get('player'), in_progress=not complete,
                   source=f'ESPN (through Week {n_done}, in progress)' if not complete else 'ESPN', status=status.get(M(t['id']), 'current'))
        if complete:
            fin = t['rankCalculatedFinal']
            made = bool(seed and seed <= playoff_teams)
            row.update(playoff_seed=seed if made else None, made_playoffs=made, had_bye=bool(made and seed <= byes), final_place=fin,
                       playoff_result='Champion' if fin == 1 else 'Runner-up' if fin == 2 else
                       ('Lost semifinal' if fin <= 4 else 'Lost first round') if made else 'Missed playoffs')
        new_rows.append(row)
    seasons += sorted(new_rows, key=lambda r: (r['reg_rank'] or 99))
    save('seasons.json', seasons)

    if complete:  # playoff bracket games straight from ESPN
        try:
            pg = [g for g in load('playoff_games.json', []) if g['year'] != season]
            srow = {r['manager']: r for r in new_rows}
            periods = sorted({m['matchupPeriodId'] for m in sched if m['matchupPeriodId'] > reg_weeks and m.get('playoffTierType') == 'WINNERS_BRACKET'})
            names = {1: ['F'], 2: ['SF', 'F'], 3: ['R1', 'SF', 'F']}.get(len(periods), [f'P{i}' for i in range(len(periods))])
            rnd = dict(zip(periods, names))
            rname = {'R1': 'First round', 'SF': 'Semifinal', 'F': 'Championship', '3rd': '3rd-place game'}
            for m in sched:
                if m['matchupPeriodId'] <= reg_weeks or not m.get('home') or not m.get('away') or m.get('winner') in (None, 'UNDECIDED'):
                    continue
                tier = m.get('playoffTierType')
                if tier == 'WINNERS_BRACKET':
                    rd = rnd[m['matchupPeriodId']]
                elif tier == 'WINNERS_CONSOLATION_LADDER' and m['matchupPeriodId'] == periods[-1]:
                    rd = '3rd'
                else:
                    continue
                win, los = (m['home'], m['away']) if m['winner'] == 'HOME' else (m['away'], m['home'])
                W, L = srow[M(win['teamId'])], srow[M(los['teamId'])]
                pg.append(dict(year=season, round=rd, round_name=rname.get(rd, rd), winner=W['manager'], winner_name=W['manager_name'],
                               winner_team=W['team'], winner_seed=W['playoff_seed'], winner_record=f"{W['wins']}-{W['losses']}",
                               loser=L['manager'], loser_name=L['manager_name'], loser_team=L['team'], loser_seed=L['playoff_seed'],
                               loser_record=f"{L['wins']}-{L['losses']}", upset=(W['playoff_seed'] or 0) > (L['playoff_seed'] or 0),
                               seed_gap=abs((W['playoff_seed'] or 0) - (L['playoff_seed'] or 0)),
                               winner_score=r2(win.get('totalPoints')), loser_score=r2(los.get('totalPoints')), note='ESPN'))
            save('playoff_games.json', pg)
        except Exception as e:
            print('playoff games skipped:', e)

    # --- formats, records, managers
    formats = [f for f in load('formats.json', []) if f['year'] != season]
    formats.append(dict(year=season, teams=len(teams), games=reg_weeks if complete else n_done, playoff_teams=playoff_teams, bye_rule='',
                        source='ESPN' if complete else f'ESPN (through Week {n_done}, in progress)', in_progress=not complete))
    save('formats.json', sorted(formats, key=lambda f: f['year']))
    records = [r for r in load('records.json', []) if r.get('year') != season or not str(r.get('id', '')).endswith(str(season))]
    note = None if complete else f'{season} through Week {last_week}'
    if games:
        hi = max(games, key=lambda g: g['pts'])
        records.append(dict(id=f'teamweek-{season}', category='Most team points in a week', year=season, week=hi['week'], team=hi['team'],
                            manager=hi['manager'], manager_name=hi['manager_name'], player=None, pts=hi['pts'], note=note))
    if top:
        tp = top[0]
        records.append(dict(id=f'playerweek-{season}', category='Most player points in a week', year=season, week=tp['week'], team=tp['team'],
                            manager=tp['manager'], manager_name=tp['manager_name'], player=f"{tp['player']} ({tp['position']})", pts=tp['pts'], note=note))
    if complete:
        b = max(new_rows, key=lambda r: r['pf'] or 0)
        records.append(dict(id=f'season-{season}', category='Most points in a season', year=season, week=None, team=b['team'],
                            manager=b['manager'], manager_name=b['manager_name'], player=None, pts=b['pf']))
    save('records.json', records)
    in_season = {M(t) for t in teams}
    for m in managers:
        if m['manager'] in in_season and (m.get('last_year') or 0) < season:
            m['last_year'] = season
    save('managers.json', managers)
    save('espn_teams.json', {str(k): v for k, v in sorted(tmap.items())})

    save('current/games.json', games)
    if complete:  # keep every finished season's games for the all-time win/loss scoring records
        hist = [g for g in load('games_history.json', []) if g['year'] != season]
        hist += [dict(g, year=season, id=f"{season}|{g['id']}") for g in games]
        save('games_history.json', hist)
        tw = [t for t in load('top_weeks_history.json', []) if t['year'] != season]
        tw += [dict(t, year=season, id=f"{season}|{t['id']}") for t in top]
        save('top_weeks_history.json', tw)
        # keep the finished season's full detail: next season's run overwrites data/current/
        for name, obj in (('games', games), ('player_weeks', pw), ('players', players), ('top_weeks', top), ('teams', team_rows),
                          ('league', load('current/league.json', {}))):
            save(f'archive/{season}/{name}.json', obj)
    save('current/players.json', players)
    save('current/player_weeks.json', pw)
    save('current/top_weeks.json', top)
    save('current/remaining.json', remaining)
    save('current/teams.json', team_rows)
    save(f'model/player_proj_{season}.json', proj_rows)

    # ------------------------------------------------------------ predictions
    rng = random.Random(season * 100 + (upcoming[0] if upcoming else 0))
    history = []
    for fn in sorted(os.listdir(MODEL)):
        if fn.startswith('player_proj_') and fn != f'player_proj_{season}.json':
            history += load('model/' + fn, [])
    # backtest: predict each finished week using only data from before it
    bt = []
    for w in sorted(done):
        prior = history + [r for r in proj_rows if r['week'] < w]
        if len([r for r in prior if r['proj'] > 0.5]) < 150:
            continue  # not enough history yet (first weeks of the first ESPN season)
        model = ResidualModel(prior)
        for m in done[w]:
            a, b = m['sides']
            la = [e for _, e in best_lineup(a['entries'], counts, 'proj')[1]]
            lb = [e for _, e in best_lineup(b['entries'], counts, 'proj')[1]]
            p = win_prob(model, la, lb, rng, sims=5000)
            bt.append(dict(week=w, a=M(a['team']), b=M(b['team']), p=p, proj_a=r2(sum(e['proj'] for e in la)), proj_b=r2(sum(e['proj'] for e in lb)),
                           pts_a=a['pts'], pts_b=b['pts'], y=1 if a['pts'] > b['pts'] else 0, playoff=w > reg_weeks))
    # fit on both sides of every game so the calibration has no home/away tilt (intercept stays ~0)
    cal = fit_platt([g['p'] for g in bt] + [1 - g['p'] for g in bt], [g['y'] for g in bt] + [1 - g['y'] for g in bt]) if len(bt) >= 30 else (0.0, 1.0)
    cal = (0.0, cal[1])
    backtest = []
    for g in bt:
        pc = calibrate(g['p'], cal)
        for me, op, p, pm, po, sm, so, y in ((g['a'], g['b'], pc, g['proj_a'], g['proj_b'], g['pts_a'], g['pts_b'], g['y']),
                                             (g['b'], g['a'], 1 - pc, g['proj_b'], g['proj_a'], g['pts_b'], g['pts_a'], 1 - g['y'])):
            backtest.append(dict(id=f"{g['week']}|{me}", week=g['week'], manager=me, manager_name=mname[me], opp=op, opp_name=mname[op],
                                 p_win=round(p, 4), proj=pm, opp_proj=po, pts=sm, opp_pts=so, won=bool(y), favored=p > 0.5,
                                 correct=(p > 0.5) == bool(y)))
    n = len(bt)
    model_row = dict(id='model', season=season, games=n, sims=SIMS, calibration_a=round(cal[0], 3), calibration_b=round(cal[1], 3))
    if n:
        pcs = [calibrate(g['p'], cal) for g in bt]
        model_row.update(
            correct=sum((p > 0.5) == bool(g['y']) for p, g in zip(pcs, bt)),
            accuracy=round(sum((p > 0.5) == bool(g['y']) for p, g in zip(pcs, bt)) / n, 3),
            brier=round(sum((p - g['y']) ** 2 for p, g in zip(pcs, bt)) / n, 4),
            log_loss=round(-sum(math.log(p if g['y'] else 1 - p) for p, g in zip([min(max(p, 1e-3), 1 - 1e-3) for p in pcs], bt)) / n, 4),
            proj_fav_accuracy=round(sum((g['proj_a'] > g['proj_b']) == bool(g['y']) for g in bt) / n, 3),
            confident=sum(1 for p in pcs if p >= 0.7 or p <= 0.3),
            confident_correct=sum(1 for p, g in zip(pcs, bt) if (p >= 0.7 and g['y']) or (p <= 0.3 and not g['y'])))
    preds, lineups = [], []
    if upcoming:
        w, ms = upcoming
        model = ResidualModel(history + proj_rows)
        model_row.update(week=w, residual_sample=model.n, playoff=w > reg_weeks)
        for m in ms:
            a, b = m['sides']
            ta, la = best_lineup(a['entries'], counts, 'proj')
            tb, lb = best_lineup(b['entries'], counts, 'proj')
            ca, cb = (m.get('carry') or {}).get(a['team'], 0.0), (m.get('carry') or {}).get(b['team'], 0.0)
            if ca or cb:
                p = win_prob_banked(model, [e for _, e in la], [e for _, e in lb], rng, ca - cb, cal)
            else:
                p = calibrate(win_prob(model, [e for _, e in la], [e for _, e in lb], rng), cal)
            for me, op, pp, tm, to, lu in ((a, b, p, ta, tb, la), (b, a, 1 - p, tb, ta, lb)):
                row = dict(id=f"{w}|{M(me['team'])}", week=w, matchup=f"{w}|{M(a['team'])}", manager=M(me['team']),
                           manager_name=mname[M(me['team'])], team=tname(me['team']), opp=M(op['team']), opp_name=mname[M(op['team'])],
                           proj=tm, opp_proj=to, p_win=round(pp, 4), home=me is a,
                           bracket=tier_name(m.get('tier')) if w > reg_weeks else None)
                if m.get('legs', 1) > 1:  # chance to win the whole matchup, counting the points already banked
                    row.update(leg=m['leg'], legs=m['legs'], carry=(m.get('carry') or {}).get(me['team'], 0.0),
                               opp_carry=(m.get('carry') or {}).get(op['team'], 0.0))
                preds.append(row)
                order = {0: 0, 2: 1, 4: 2, 6: 3, 23: 4, 7: 5, 16: 6, 17: 7, 18: 8}
                for i, (s, e) in enumerate(sorted(lu, key=lambda x: (order.get(x[0], 9), -x[1]['proj']))):
                    lineups.append(dict(id=f"{M(me['team'])}|{i}", manager=M(me['team']), slot=SLOT_NAME.get(s, str(s)), player=e['name'],
                                        position=e['pos'], proj=e['proj'], started=e['slot'] not in BENCH_SLOTS))
    save('current/predictions.json', preds)
    save('current/pred_lineups.json', lineups)
    save('current/backtest.json', backtest)
    save('current/model.json', [model_row])

    # ------------------------------------------------------------ meta
    finished = sorted({r['year'] for r in seasons if not r.get('in_progress') and r.get('final_place') == 1})
    now = datetime.datetime.now(datetime.timezone.utc)
    save('meta.json', dict(season=season, last_complete=finished[-1] if finished else season - 1, week=n_done, last_week=last_week, reg_weeks=reg_weeks,
                           in_progress=not complete, next_week=upcoming[0] if upcoming else None,
                           latest_draft=max([p['year'] for p in picks] or [season]),
                           updated=now.isoformat(timespec='minutes'), updated_label=f'{now:%b} {now.day}, {now.year}'))
    print(f'done: {len(games)} team-weeks, {len(players)} player rows, {len(preds)} prediction rows, backtest {n} games', model_row)
    return 0


if __name__ == '__main__':
    sys.exit(main())
