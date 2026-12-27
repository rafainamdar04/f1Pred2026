# F1 Race Oracle

Predicts the podium of every Formula 1 Grand Prix after qualifying, and checks itself against qualifying positions alone. It also predicts qualifying and the 2027 title chances. It is set up for the 2027 season and updates itself after every session.

**Live site:** https://frontend-pearl-chi-56.vercel.app/ (unofficial fan project, not affiliated with Formula 1)

**Main question:** can a model predict the F1 podium (1st, 2nd, 3rd) better than qualifying positions alone?

**Second result:** each driver's and constructor's chance of winning the 2027 title.

```mermaid
flowchart LR
  A[Jolpica F1 API] --> B[Checked results<br/>2021 onwards]
  B --> C[Features from<br/>earlier races only]
  C --> D[Before the weekend:<br/>qualifying order]
  C --> E[After qualifying:<br/>chance of 1st, 2nd, 3rd]
  D --> E
  C --> F[After each race:<br/>title chances]
  D --> G[Frozen predictions]
  E --> G
  F --> G
  G --> H[Static JSON<br/>+ React site]
```

The podium model is a regularised Plackett-Luce model with five inputs: qualifying position, gap to pole, driver form, team form and qualifying surprise. Its baseline is the same model with qualifying position only. Qualifying and title strength use XGBoost. Everything is retrained for every race, with the same inputs and settings all season. An hourly GitHub Actions job fetches new results, checks them and publishes. There is no server or database.

## Results

<!-- results:start -->
115 races, 2022 to 2026. Each was predicted by a model fitted only on earlier races. These are not predictions published at the time. In brackets: 95% range from resampling races.

| Per race | Podium drivers correct, of 3 | Exact positions correct, of 3 | Log loss (lower is better) |
|---|---|---|---|
| **Podium model** | 1.98 (1.85 to 2.11) | 1.07 (0.91 to 1.23) | 1.76 (1.67 to 1.86) |
| Qualifying position only | 1.92 (1.80 to 2.04) | 0.97 (0.83 to 1.12) | 1.95 (1.86 to 2.04) |
| Difference | +0.06 (-0.03 to +0.16) | +0.10 (-0.07 to +0.26) | -0.19 (-0.25 to -0.13) |
<!-- results:end -->

So far: the model's chances are clearly better than those from qualifying position alone (log loss), but naming more of the podium drivers could still be chance. Qualifying position and driver form carry most of the information. The other three inputs add nothing clear. All past seasons have been explored, so 2027 is the only untouched test, and the live score on the [Model page](https://frontend-pearl-chi-56.vercel.app/model) is what counts. The [background check](docs/backtest.md) has the effect of removing each input. The [data exploration notebook](notebooks/eda.ipynb) shows what goes with a podium besides qualifying, and how past championships were won.

## What was wrong in the first version

The first version claimed to be leak-free, but it was not:

- **Future results in a feature.** A driver's track history was averaged over all past seasons at once, so a training row for 2023 could include that race's own result and later ones.
- **Tested on its training data.** The models were trained on every finished 2026 race, then scored on those same races. The blend between old and new data was also chosen on them.

I rebuilt it as a walk-forward pipeline. Features are updated only after a race has been processed, and each race is predicted by a model trained only on earlier races. Settings were compared on 2022 to 2024 only. A [test](tests/test_pipeline.py) changes later results and checks that a race's features do not move. Live predictions are frozen before the session they predict and never rewritten.

## Limits

- There are few races, so small differences can be noise.
- Predictions use the qualifying order, in training and live. Grid penalties are not known to the model.
- Weather, tyres, practice and reliability are not used.
- The title forecast was tuned on three seasons, so its percentages are rough.
- The 2026 predictions shown on the site were published by the first version.

## Run it

```bash
pip install -r requirements-dev.txt
python -m pytest             # includes the leakage test
python -m f1 backtest        # check the podium model on past races, rewrite docs/backtest.md and the table above
python -m f1 eda             # rebuild only the chart data the notebook reads (update does this too)
python -m f1 update          # download, check, predict, rebuild the site data
cd frontend && npm ci && npm run dev
```

The code is in `f1/` (pipeline) and `frontend/` (site). To start a new season, add `data_ref/season_YYYY.json` with the calendar and driver line-up.
