# F1 Race Oracle

Predicts the finishing order of each Formula 1 Grand Prix, before and after qualifying, and scores itself against simple baselines. Currently set up for the **2027 season**.

Live: https://frontend-pearl-chi-56.vercel.app/ · Unofficial fan project, not affiliated with Formula 1.

## Question

Can a learned ranking model predict race results better than the starting grid?

On held-out races from 2025 onwards, **not overall**: see [docs/backtest.md](docs/backtest.md). After qualifying the model matches the grid on mean position error and is about level on top-3 overlap, but it is clearly worse at picking the winner. The qualifying model is level with a simple recent-form baseline.

## The loop

1. **Before qualifying:** predict the qualifying order from past results, then predict the race from that expected grid. Both are frozen when qualifying starts.
2. **After qualifying:** compare predicted and actual qualifying, retrain with the real grid, the gap to pole and each driver's surprise, and predict the race again. Frozen when the race starts.
3. **After the race:** add the result, retrain, update standings and the title forecast, and predict qualifying for the next race.

The title forecast (`f1/title.py`) simulates the remaining races 20,000 times from current points and form.

## How it works

1. `f1/data.py` downloads results and qualifying from the [Jolpica F1 API](https://github.com/jolpica/jolpica-f1) into `data_ref/results.csv`.
2. `f1/model.py` builds features from earlier races only (driver and team form, circuit history, qualifying form, experience; after qualifying also grid and gap to pole) and trains an XGBoost ranker (`rank:ndcg`). Explanations are SHAP values relative to the field.
3. `f1/backtest.py` walks forward race by race and compares against two baselines: recent points and starting grid.
4. `f1/publish.py` freezes each prediction (pre-quali when qualifying starts, post-quali when the race starts) and writes the JSON the React site reads.

A GitHub Actions job runs this daily and more often Friday to Sunday. There is no server or database.

## Run it

```bash
pip install -r requirements-dev.txt
python -m pytest            # includes a data-leakage test
python -m f1 update         # download, predict, rebuild site data, rewrite the backtest
cd frontend && npm ci && VITE_STATIC_API=true npm run dev
```

Set the `VITE_STATIC_API=true` environment variable in your host's build settings as well.

## New season

Add `data_ref/season_YYYY.json` (calendar in UTC and the driver line-up). The newest file is used.

## Limitations

- Grid penalties are not known before the race, so qualifying position stands in for the grid.
- If the data source publishes qualifying late, there may be no post-qualifying prediction for that race.
- The title forecast assumes the listed calendar and line-up. It was tuned on three seasons, so its percentages are rough.
- No weather, tyre, practice or reliability features.
- Model settings were compared on 2022–2024; there are few races, so differences of a few percent are noise.
