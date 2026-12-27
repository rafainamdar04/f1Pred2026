# F1 Race Oracle

**Can a model predict the F1 podium (1st, 2nd, 3rd) better than qualifying positions alone?**

<!-- answer:start -->
**Partly: on past races its chances for each podium place are better, but it does not clearly name more of the podium drivers.**

- Chances: the driver who really finished in each podium place was typically given a 17% chance by the model and 14% from qualifying position alone. That gain is clear.
- Podium drivers named: 1.98 of 3 per race for the model, 1.92 for the top three qualifiers. The difference is +0.06 (95% range -0.03 to +0.16), so it could be luck.
- Recent seasons: the gain in the chances is smaller in 2025-2026 (0.08 in log loss) than in 2022-2024 (0.26). In podium drivers named it is +0.09 against +0.04 per race, and neither is clear.
- Inputs: gap to pole, team form and qualifying surprise add nothing measurable once the other inputs are known.
- Smaller model: with only qualifying position and driver form, log loss is 1.75, against 1.76 for the full model (lower is better).
<!-- answer:end -->

A second result is each driver's and constructor's chance of winning the 2027 title.

**Live site:** https://frontend-pearl-chi-56.vercel.app/ · **Report:** [docs/report.md](docs/report.md) · Unofficial fan project, not affiliated with Formula 1.

## How it is tested

The model and a baseline are scored on the same races. The baseline is the same kind of model with qualifying position as its only input, so its podium is the top three qualifiers.

<!-- results:start -->
115 races, 2022-2026. Each was predicted by a model fitted only on earlier races. These are not predictions published at the time. In brackets: 95% range from resampling races.

| Races | Model | Podium drivers correct, of 3 | Exact positions correct, of 3 | Typical chance given to the real result | Log loss (lower is better) |
|---|---|---|---|---|---|
| All, 2022-2026 (115) | **Podium model** | 1.98 (1.85 to 2.11) | 1.07 (0.91 to 1.23) | 17% | 1.76 (1.67 to 1.86) |
| All, 2022-2026 (115) | Only qualifying position and driver form | 1.99 (1.86 to 2.12) | 1.11 (0.95 to 1.28) | 17% | 1.75 (1.67 to 1.84) |
| All, 2022-2026 (115) | Qualifying position only | 1.92 (1.80 to 2.04) | 0.97 (0.83 to 1.12) | 14% | 1.95 (1.86 to 2.04) |
| All, 2022-2026 (115) | Podium model minus qualifying | +0.06 (-0.03 to +0.16) | +0.10 (-0.07 to +0.26) | | -0.19 (-0.25 to -0.13) |
| 2022-2024 (68) | Podium model minus qualifying | +0.04 (-0.09 to +0.18) | +0.28 (+0.07 to +0.50) | | -0.26 (-0.35 to -0.17) |
| 2025-2026 (47) | Podium model minus qualifying | +0.09 (-0.06 to +0.23) | -0.17 (-0.43 to +0.09) | | -0.08 (-0.15 to -0.01) |
<!-- results:end -->

The [background check](docs/backtest.md) has the full table and the effect of each input. The [notebook](notebooks/eda.ipynb) explores the data. All past seasons were used to build the model, so the real test is 2027: both podiums are saved after each qualifying, frozen when the race starts, and scored on the site.

## How it works

```mermaid
flowchart LR
  A[Jolpica F1 API] --> B[Checked results<br/>2021 onwards]
  B --> C[Features from<br/>earlier races only]
  C --> D[Before qualifying:<br/>qualifying order]
  C --> E[After qualifying:<br/>chance of 1st, 2nd, 3rd]
  D --> E
  C --> F[After each race:<br/>title chances]
  D --> G[Frozen predictions]
  E --> G
  F --> G
  G --> H[Static JSON<br/>+ React site]
```

The podium model is a regularised Plackett-Luce model with five inputs: qualifying position, gap to pole, driver form, team form and qualifying surprise. The qualifying forecast and the strengths behind the title simulation use XGBoost. Everything is retrained before each race with the same inputs and settings. An hourly GitHub Actions job fetches results, checks them and publishes. There is no server or database.

## What was wrong in the first version

- **Future results in a feature.** A driver's track history was averaged over all seasons at once, so a training row could include that race's own result and later ones.
- **Tested on its training data.** The models were trained on every finished 2026 race, then scored on those same races.

I rebuilt it so that every race is predicted only from earlier races. A [test](tests/test_pipeline.py) changes later results and checks that the prediction does not move.

## Limits

- 2021 to 2026 was used to build the model, so 2027 is the real test.
- One champion per title a year cannot prove the title chances right or wrong.
- A season has about two dozen races, so small differences can be luck.
- Grid penalties, weather, tyres, practice and reliability are not used.

## Run it

```bash
pip install -r requirements-dev.txt
python -m pytest             # includes the leakage tests and a rehearsal of 2027 rounds 1-3
python -m f1 backtest        # check the models on past races, refresh the numbers here and in docs/
python -m f1 update          # download, check, predict, rebuild the site data
cd frontend && npm ci && npm run dev
```

The code is in `f1/` (pipeline) and `frontend/` (site). To start a new season, add `data_ref/season_YYYY.json` with the calendar and driver line-up. Built with AI assistance: see the end of the [report](docs/report.md).
