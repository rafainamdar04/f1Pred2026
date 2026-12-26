# F1 Race Oracle

Predicts the finishing order of each Formula 1 Grand Prix, before and after qualifying, and scores itself against simple baselines. Currently set up for the **2027 season**.

Live: https://frontend-pearl-chi-56.vercel.app/ · Unofficial fan project, not affiliated with Formula 1.

## Question

Can a learned ranking model predict race results better than the starting grid?

On held-out races from 2025 onwards (47 races), **partly**: see [docs/backtest.md](docs/backtest.md). After qualifying the model beats the grid on mean position error (3.30 vs 3.44 places) and top-3 overlap (70% vs 67%), but it is clearly worse at picking the winner (51% vs 66%). Before qualifying it beats a recent-points baseline on every measure. The qualifying model is slightly behind a simple recent-form baseline.

## The loop

1. **Before the weekend:** predict the qualifying order from past results, then predict the race from that expected grid. Both are frozen when the weekend's first competitive session starts: sprint qualifying on sprint weekends, qualifying otherwise.
2. **After qualifying:** compare predicted and actual qualifying, retrain with the real grid, the gap to pole and each driver's surprise, and predict the race again. Frozen when the race starts.
3. **After the race:** add the result, retrain, update standings and the title forecast, and predict qualifying for the next race.

The title forecast (`f1/title.py`) simulates the remaining races 20,000 times from current points and form.

## How it works

1. `f1/data.py` downloads results, sprints and qualifying from the [Jolpica F1 API](https://github.com/jolpica/jolpica-f1) into `data_ref/results.csv`. Each past season is checked against the official driver and constructor standings before it is marked verified in `data_ref/manifest.json`, and is never downloaded again. `f1/schedule.py` keeps the calendar in step with Jolpica's, matching races by circuit so added or cancelled races can't shift results onto the wrong round. `f1/checks.py` holds the rules the data must pass before anything is published.
2. `f1/model.py` builds features from earlier races only (driver and team form, circuit history, qualifying form, experience; after qualifying also grid and gap to pole) and trains an XGBoost ranker (`rank:ndcg`). Explanations are SHAP values relative to the field.
3. `f1/backtest.py` walks forward race by race and compares against two baselines: recent points and starting grid.
4. `f1/publish.py` freezes each prediction (before-the-weekend ones at the first competitive session, post-quali when the race starts) and writes the JSON the React site reads.

A GitHub Actions job checks every hour, without downloading anything, whether data is missing or a prediction is due (`python -m f1.due`), and only then runs the update. It keeps retrying hourly until everything is in and verified, and only commits when the data changed. It fails, and GitHub emails you, if data breaks a rule or results are more than 3 days late; broken data is never published. There is no server or database.

Points rules are the same everywhere: standings, profiles, the title forecast and its backtest use official points (Grand Prix plus sprint). The form features use today's points table for every season, so the old fastest-lap point doesn't make seasons look different.

## Run it

```bash
pip install -r requirements-dev.txt
python -m pytest            # includes a data-leakage test
python -m f1.due            # is anything missing or due? (no downloads)
python -m f1 update         # sync calendar, download, check, predict, rebuild site data, rewrite the backtest
cd frontend && npm ci && npm run dev
```

## New season

Add `data_ref/season_YYYY.json` (calendar in UTC, including sprint qualifying times, and the driver line-up of 22 drivers in 11 teams). The newest file is used. If Jolpica's id for a driver differs from the one in the file, add `"jolpica_id"` to that driver. Once Jolpica publishes the season, the calendar follows it automatically.

## Limitations

- Grid penalties are not known before the race, so qualifying position stands in for the grid.
- If the data source publishes qualifying late, there may be no post-qualifying prediction for that race.
- The title forecast assumes the listed calendar and line-up. It was tuned on three seasons, so its percentages are rough.
- No weather, tyre, practice or reliability features.
- Model settings were compared on 2022–2024; there are few races, so differences of a few percent are noise.
