# F1 Race Oracle

Predicts the finishing order of every Formula 1 Grand Prix, before and after qualifying, and checks itself against simple methods that need no machine learning. It is set up for the 2027 season and updates itself.

**Live site:** https://frontend-pearl-chi-56.vercel.app/ (unofficial fan project, not affiliated with Formula 1)

**Question:** can a learned ranking model beat the obvious guesses, such as "they finish where they start"?

```mermaid
flowchart LR
  A[Jolpica F1 API] --> B[Checked results<br/>2021 onwards]
  B --> C[Features from<br/>earlier races only]
  C --> D[1. Qualifying order]
  D --> E[2. Race, before<br/>qualifying]
  D --> F[3. Race, after<br/>qualifying]
  E --> G[Frozen predictions]
  F --> G
  G --> H[Static JSON<br/>+ React site]
```

The models are XGBoost rankers, retrained for every race. An hourly GitHub Actions job fetches new results, checks them and publishes. There is no server or database.

## Results

<!-- results:start -->
Backtest on held-out seasons (2025, 2026, 47 races). These are past races replayed in order, not predictions published at the time.

| Predicting | Method | Top-3 overlap | Winner / pole correct | NDCG@10 | Mean position error |
|---|---|---|---|---|---|
| Race, before qualifying | **Model** | 54.6% | 34.0% | 0.854 | 3.92 |
|  | Recent points | 53.9% | 21.3% | 0.844 | 4.00 |
| Race, after qualifying | **Model** | 70.2% | 55.3% | 0.887 | 3.30 |
|  | Starting grid | 67.4% | 66.0% | 0.888 | 3.44 |
| Qualifying | **Model** | 51.8% | 19.1% | 0.905 | 3.03 |
|  | Recent qualifying | 53.9% | 19.1% | 0.909 | 2.99 |
<!-- results:end -->

After qualifying, the starting grid is a hard baseline: the model is closer on average position but worse at naming the winner. Simple recent form is about as good as the qualifying model. The [full backtest](docs/backtest.md) also has the tuning seasons, where the model loses to recent points before qualifying.

## What was wrong in the first version

The first version claimed to be leak-free, but it was not:

- **Future results in a feature.** A driver's track history was averaged over all past seasons at once, so a training row for 2023 could include that race's own result and later ones.
- **Tested on its training data.** The models were trained on every finished 2026 race, then scored on those same races. The blend between old and new data was also chosen on them.

I rebuilt it as a walk-forward pipeline. Features are updated only after a race has been processed, and each race is predicted by a model trained only on earlier races. Settings were compared on 2022 to 2024 and tested on later seasons. A [test](tests/test_pipeline.py) changes later results and checks that a race's features do not move. Live predictions are frozen before the session they predict and never rewritten.

## Limits

- There are few races, so small differences can be noise. The same code on a different computer builds slightly different trees and can move "winner correct" by a race or two.
- Live predictions use qualifying position as the grid. The backtest uses the real grid, including penalties, so it has slightly better information.
- Weather, tyres, practice and reliability are not used.
- The title forecast was tuned on three seasons, so its percentages are rough.
- The 2026 predictions shown on the site were published by the first version.

## Run it

```bash
pip install -r requirements-dev.txt
python -m pytest             # includes the leakage test
python -m f1 backtest        # rewrite docs/backtest.md and the table above
python -m f1 update          # download, check, predict, rebuild the site data
cd frontend && npm ci && npm run dev
```

The code is in `f1/` (pipeline) and `frontend/` (site). To start a new season, add `data_ref/season_YYYY.json` with the calendar and driver line-up.
