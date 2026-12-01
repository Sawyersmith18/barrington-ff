# Barrington Fantasy Football · League History

The league's history since 2010 — standings, playoffs, drafts, team pages, fun stats — plus a live
current-season tab with weekly win probabilities.

**Site:** https://sawyersmith18.github.io/barrington-ff/

## How it stays current

`.github/workflows/site.yml` runs `scripts/update.py` every Tuesday morning (13:17 UTC) from September
through January, and whenever you click **Actions → Update and publish → Run workflow**. The script:

1. pulls every finished week of the current season from ESPN's public league API (league 1353592537),
2. rebuilds `data/current/*.json` and that season's rows in the history files
   (standings, records, draft picks, and final placements + playoff games once the playoffs end),
3. checks every team's wins and points against ESPN's own standings (the run fails rather than publish bad numbers),
4. backtests and runs the win-probability model for the next week,
5. commits the data and republishes the site.

New seasons are picked up automatically once the league is renewed on ESPN; a new team owner is added
as a manager from their ESPN first name (edit `data/espn_teams.json` and `data/managers.json` to rename).

## Win probabilities

For each matchup, each team gets its best legal lineup from its whole roster using ESPN's weekly
projections. Each starter's score is simulated as projection + a "projection miss" drawn from how far
ESPN's projections have actually missed for that position and projection range (every rostered
player-week this league has logged, `data/model/`). 20,000 simulations per game give the win %, which is
then calibrated against backtested results. Every past week is predicted using only earlier weeks, and
the site reports how those out-of-sample predictions did.

A gradient-boosted model (e.g. XGBoost) isn't used on purpose: there are only ~6 games a week, far too
few to train one without overfitting, while the player-level simulation learns from thousands of
player-weeks and improves every week.

## Files

- `index.html`, `assets/` — the site (plain HTML/JS, d3 from a CDN)
- `data/*.json` — league history (2010–2025 from NFL.com screens and newsletters; ESPN from 2026)
- `data/current/` — current-season detail, predictions and backtest (written by the script)
- `data/model/` — logged projections vs. actual points, the model's training data
