# Backtest

Each race is predicted by a model trained only on earlier races. Model settings were compared on the tuning seasons only. Regenerate with `python -m f1 backtest`.

## Held out: 2025 onwards (47 races)

| Method | Top-3 overlap | Winner correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Model, before qualifying | 54.6% | 34.0% | 0.854 | 3.92 |
| Baseline: recent points | 53.9% | 21.3% | 0.844 | 4.00 |
| Model, after qualifying | 70.2% | 55.3% | 0.887 | 3.30 |
| Baseline: starting grid | 67.4% | 66.0% | 0.888 | 3.44 |

Qualifying order (starting grid used where official qualifying is missing):

| Method | Top-3 overlap | Pole correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Qualifying model | 51.8% | 19.1% | 0.905 | 3.03 |
| Baseline: recent qualifying | 53.9% | 19.1% | 0.909 | 2.99 |

## Tuning seasons (68 races)

| Method | Top-3 overlap | Winner correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Model, before qualifying | 45.6% | 51.5% | 0.863 | 3.75 |
| Baseline: recent points | 52.9% | 58.8% | 0.868 | 3.67 |
| Model, after qualifying | 60.3% | 60.3% | 0.881 | 3.25 |
| Baseline: starting grid | 64.7% | 51.5% | 0.865 | 3.51 |

Qualifying order (starting grid used where official qualifying is missing):

| Method | Top-3 overlap | Pole correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Qualifying model | 53.9% | 35.3% | 0.895 | 3.26 |
| Baseline: recent qualifying | 57.8% | 39.7% | 0.893 | 3.32 |

## Championship forecasts

Chance given to the eventual champion at four points of each season, on official points (Grand Prix plus sprint). The simulator was tuned on 2022-2024, so only later seasons are a fair test, and one title a year is far too few to prove calibration.

| Season | After race | Title | Champion | Chance given | Forecast favourite |
|---|---|---|---|---|---|
| 2022 | 0 of 22 | driver | max_verstappen | 41% | max_verstappen (41%) |
| 2022 | 0 of 22 | constructor | red_bull | 58% | red_bull (58%) |
| 2022 | 5 of 22 | driver | max_verstappen | 30% | leclerc (32%) |
| 2022 | 5 of 22 | constructor | red_bull | 33% | ferrari (36%) |
| 2022 | 11 of 22 | driver | max_verstappen | 90% | max_verstappen (90%) |
| 2022 | 11 of 22 | constructor | red_bull | 86% | red_bull (86%) |
| 2022 | 16 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2022 | 16 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2023 | 0 of 22 | driver | max_verstappen | 34% | max_verstappen (34%) |
| 2023 | 0 of 22 | constructor | red_bull | 36% | red_bull (36%) |
| 2023 | 5 of 22 | driver | max_verstappen | 56% | max_verstappen (56%) |
| 2023 | 5 of 22 | constructor | red_bull | 92% | red_bull (92%) |
| 2023 | 11 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2023 | 11 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2023 | 16 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2023 | 16 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2024 | 0 of 24 | driver | max_verstappen | 59% | max_verstappen (59%) |
| 2024 | 0 of 24 | constructor | mclaren | 11% | red_bull (51%) |
| 2024 | 6 of 24 | driver | max_verstappen | 77% | max_verstappen (77%) |
| 2024 | 6 of 24 | constructor | mclaren | 6% | red_bull (81%) |
| 2024 | 12 of 24 | driver | max_verstappen | 98% | max_verstappen (98%) |
| 2024 | 12 of 24 | constructor | mclaren | 9% | red_bull (82%) |
| 2024 | 18 of 24 | driver | max_verstappen | 92% | max_verstappen (92%) |
| 2024 | 18 of 24 | constructor | mclaren | 88% | mclaren (88%) |
| 2025 | 0 of 24 | driver | norris | 17% | max_verstappen (43%) |
| 2025 | 0 of 24 | constructor | mclaren | 26% | red_bull (28%) |
| 2025 | 6 of 24 | driver | norris | 29% | piastri (48%) |
| 2025 | 6 of 24 | constructor | mclaren | 92% | mclaren (92%) |
| 2025 | 12 of 24 | driver | norris | 44% | piastri (55%) |
| 2025 | 12 of 24 | constructor | mclaren | 100% | mclaren (100%) |
| 2025 | 18 of 24 | driver | norris | 21% | piastri (77%) |
| 2025 | 18 of 24 | constructor | mclaren | 100% | mclaren (100%) |
| 2026 | 0 of 23 | driver | antonelli | 2% | max_verstappen (54%) |
| 2026 | 0 of 23 | constructor | mercedes | 9% | mclaren (57%) |
| 2026 | 5 of 23 | driver | antonelli | 85% | antonelli (85%) |
| 2026 | 5 of 23 | constructor | mercedes | 83% | mercedes (83%) |
| 2026 | 11 of 23 | driver | antonelli | 87% | antonelli (87%) |
| 2026 | 11 of 23 | constructor | mercedes | 84% | mercedes (84%) |
| 2026 | 17 of 23 | driver | antonelli | 100% | antonelli (100%) |
| 2026 | 17 of 23 | constructor | mercedes | 100% | mercedes (100%) |
