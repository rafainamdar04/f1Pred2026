# Backtest

Each race is predicted by a model trained only on earlier races. Model settings were compared on the tuning seasons only. Regenerate with `python -m f1 backtest`.

## Held out: 2025 onwards (34 races)

| Method | Top-3 overlap | Winner correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Model, before qualifying | 52.0% | 29.4% | 0.826 | 4.28 |
| Baseline: recent points | 53.9% | 14.7% | 0.817 | 4.30 |
| Model, after qualifying | 72.5% | 44.1% | 0.874 | 3.44 |
| Baseline: starting grid | 70.6% | 67.6% | 0.885 | 3.44 |

Qualifying order (starting grid used where official qualifying is missing):

| Method | Top-3 overlap | Pole correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Qualifying model | 56.9% | 23.5% | 0.895 | 3.41 |
| Baseline: recent qualifying | 56.9% | 23.5% | 0.899 | 3.34 |

## Tuning seasons (68 races)

| Method | Top-3 overlap | Winner correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Model, before qualifying | 48.5% | 52.9% | 0.867 | 3.72 |
| Baseline: recent points | 52.5% | 58.8% | 0.870 | 3.67 |
| Model, after qualifying | 58.3% | 58.8% | 0.884 | 3.28 |
| Baseline: starting grid | 64.7% | 51.5% | 0.865 | 3.51 |

Qualifying order (starting grid used where official qualifying is missing):

| Method | Top-3 overlap | Pole correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Qualifying model | 48.0% | 38.2% | 0.880 | 3.47 |
| Baseline: recent qualifying | 54.4% | 38.2% | 0.875 | 3.49 |

## Championship forecasts

Chance given to the eventual champion at four points of each season. Champions here are decided on Grand Prix points only. The simulator was tuned on 2022-2024, so only later seasons are a fair test, and one title a year is far too few to prove calibration.

| Season | After race | Title | Champion | Chance given | Forecast favourite |
|---|---|---|---|---|---|
| 2022 | 0 of 22 | driver | max_verstappen | 38% | max_verstappen (38%) |
| 2022 | 0 of 22 | constructor | red_bull | 66% | red_bull (66%) |
| 2022 | 5 of 22 | driver | max_verstappen | 46% | max_verstappen (46%) |
| 2022 | 5 of 22 | constructor | red_bull | 44% | red_bull (44%) |
| 2022 | 11 of 22 | driver | max_verstappen | 94% | max_verstappen (94%) |
| 2022 | 11 of 22 | constructor | red_bull | 92% | red_bull (92%) |
| 2022 | 16 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2022 | 16 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2023 | 0 of 22 | driver | max_verstappen | 25% | max_verstappen (25%) |
| 2023 | 0 of 22 | constructor | red_bull | 22% | mercedes (43%) |
| 2023 | 5 of 22 | driver | max_verstappen | 58% | max_verstappen (58%) |
| 2023 | 5 of 22 | constructor | red_bull | 95% | red_bull (95%) |
| 2023 | 11 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2023 | 11 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2023 | 16 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2023 | 16 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2024 | 0 of 24 | driver | max_verstappen | 61% | max_verstappen (61%) |
| 2024 | 0 of 24 | constructor | mclaren | 14% | red_bull (44%) |
| 2024 | 6 of 24 | driver | max_verstappen | 71% | max_verstappen (71%) |
| 2024 | 6 of 24 | constructor | mclaren | 10% | red_bull (71%) |
| 2024 | 12 of 24 | driver | max_verstappen | 94% | max_verstappen (94%) |
| 2024 | 12 of 24 | constructor | mclaren | 17% | red_bull (75%) |
| 2024 | 18 of 24 | driver | max_verstappen | 78% | max_verstappen (78%) |
| 2024 | 18 of 24 | constructor | mclaren | 93% | mclaren (93%) |
| 2025 | 0 of 24 | driver | norris | 19% | max_verstappen (40%) |
| 2025 | 0 of 24 | constructor | mclaren | 26% | red_bull (32%) |
| 2025 | 6 of 24 | driver | norris | 26% | piastri (45%) |
| 2025 | 6 of 24 | constructor | mclaren | 92% | mclaren (92%) |
| 2025 | 12 of 24 | driver | norris | 37% | piastri (62%) |
| 2025 | 12 of 24 | constructor | mclaren | 100% | mclaren (100%) |
| 2025 | 18 of 24 | driver | norris | 23% | piastri (75%) |
| 2025 | 18 of 24 | constructor | mclaren | 100% | mclaren (100%) |
