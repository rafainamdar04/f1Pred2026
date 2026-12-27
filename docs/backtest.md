# Backtest

Each race is predicted by a model trained only on earlier races. Model settings were compared on the tuning seasons only. Regenerate with `python -m f1 backtest`.

## Held out: 2025 onwards (47 races)

| Method | Top-3 overlap | Winner correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Model, before qualifying | 55.3% | 31.9% | 0.853 | 3.92 |
| Baseline: recent points | 53.9% | 21.3% | 0.844 | 4.00 |
| Model, after qualifying | 68.1% | 51.1% | 0.886 | 3.31 |
| Baseline: starting grid | 67.4% | 66.0% | 0.888 | 3.44 |

Qualifying order (starting grid used where official qualifying is missing):

| Method | Top-3 overlap | Pole correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Qualifying model | 53.2% | 17.0% | 0.907 | 3.03 |
| Baseline: recent qualifying | 53.9% | 19.1% | 0.909 | 2.99 |

## Tuning seasons (68 races)

| Method | Top-3 overlap | Winner correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Model, before qualifying | 44.6% | 51.5% | 0.861 | 3.76 |
| Baseline: recent points | 52.9% | 58.8% | 0.868 | 3.67 |
| Model, after qualifying | 61.8% | 60.3% | 0.882 | 3.27 |
| Baseline: starting grid | 64.7% | 51.5% | 0.865 | 3.51 |

Qualifying order (starting grid used where official qualifying is missing):

| Method | Top-3 overlap | Pole correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Qualifying model | 52.5% | 38.2% | 0.896 | 3.25 |
| Baseline: recent qualifying | 57.8% | 39.7% | 0.893 | 3.32 |

## Championship forecasts

Chance given to the eventual champion at four points of each season, on official points (Grand Prix plus sprint). The simulator was tuned on 2022-2024, so only later seasons are a fair test, and one title a year is far too few to prove calibration.

| Season | After race | Title | Champion | Chance given | Forecast favourite |
|---|---|---|---|---|---|
| 2022 | 0 of 22 | driver | max_verstappen | 39% | hamilton (41%) |
| 2022 | 0 of 22 | constructor | red_bull | 55% | red_bull (55%) |
| 2022 | 5 of 22 | driver | max_verstappen | 30% | max_verstappen (30%) |
| 2022 | 5 of 22 | constructor | red_bull | 32% | ferrari (36%) |
| 2022 | 11 of 22 | driver | max_verstappen | 90% | max_verstappen (90%) |
| 2022 | 11 of 22 | constructor | red_bull | 86% | red_bull (86%) |
| 2022 | 16 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2022 | 16 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2023 | 0 of 22 | driver | max_verstappen | 27% | hamilton (27%) |
| 2023 | 0 of 22 | constructor | red_bull | 30% | mercedes (39%) |
| 2023 | 5 of 22 | driver | max_verstappen | 62% | max_verstappen (62%) |
| 2023 | 5 of 22 | constructor | red_bull | 95% | red_bull (95%) |
| 2023 | 11 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2023 | 11 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2023 | 16 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2023 | 16 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2024 | 0 of 24 | driver | max_verstappen | 49% | max_verstappen (49%) |
| 2024 | 0 of 24 | constructor | mclaren | 14% | red_bull (44%) |
| 2024 | 6 of 24 | driver | max_verstappen | 74% | max_verstappen (74%) |
| 2024 | 6 of 24 | constructor | mclaren | 6% | red_bull (79%) |
| 2024 | 12 of 24 | driver | max_verstappen | 96% | max_verstappen (96%) |
| 2024 | 12 of 24 | constructor | mclaren | 13% | red_bull (76%) |
| 2024 | 18 of 24 | driver | max_verstappen | 87% | max_verstappen (87%) |
| 2024 | 18 of 24 | constructor | mclaren | 91% | mclaren (91%) |
| 2025 | 0 of 24 | driver | norris | 17% | max_verstappen (42%) |
| 2025 | 0 of 24 | constructor | mclaren | 27% | red_bull (29%) |
| 2025 | 6 of 24 | driver | norris | 30% | piastri (48%) |
| 2025 | 6 of 24 | constructor | mclaren | 93% | mclaren (93%) |
| 2025 | 12 of 24 | driver | norris | 39% | piastri (59%) |
| 2025 | 12 of 24 | constructor | mclaren | 100% | mclaren (100%) |
| 2025 | 18 of 24 | driver | norris | 22% | piastri (76%) |
| 2025 | 18 of 24 | constructor | mclaren | 100% | mclaren (100%) |
| 2026 | 0 of 23 | driver | antonelli | 1% | max_verstappen (51%) |
| 2026 | 0 of 23 | constructor | mercedes | 8% | mclaren (63%) |
| 2026 | 5 of 23 | driver | antonelli | 86% | antonelli (86%) |
| 2026 | 5 of 23 | constructor | mercedes | 82% | mercedes (82%) |
| 2026 | 11 of 23 | driver | antonelli | 88% | antonelli (88%) |
| 2026 | 11 of 23 | constructor | mercedes | 83% | mercedes (83%) |
| 2026 | 17 of 23 | driver | antonelli | 100% | antonelli (100%) |
| 2026 | 17 of 23 | constructor | mercedes | 100% | mercedes (100%) |
