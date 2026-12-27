# Backtest

Each race is predicted by a model trained only on earlier races. Model settings were compared on the tuning seasons only. After qualifying, the model and its baseline both use the qualifying order (the official grid only where qualifying is missing). The official grid is a reference: it includes penalties that are not known when a live prediction is made. Regenerate with `python -m f1 backtest`.

## Held out: 2025 onwards (47 races)

| Method | Top-3 overlap | Winner correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Model, before qualifying | 56.0% | 31.9% | 0.854 | 3.87 |
| Baseline: recent points | 53.9% | 21.3% | 0.844 | 4.00 |
| Model, after qualifying | 68.8% | 53.2% | 0.885 | 3.30 |
| Baseline: qualifying order | 66.0% | 63.8% | 0.889 | 3.35 |
| Reference: official grid (with penalties) | 67.4% | 66.0% | 0.888 | 3.44 |

Qualifying order (starting grid used where official qualifying is missing):

| Method | Top-3 overlap | Pole correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Qualifying model | 52.5% | 19.1% | 0.905 | 3.03 |
| Baseline: recent qualifying | 53.9% | 19.1% | 0.909 | 2.99 |

## Tuning seasons (68 races)

| Method | Top-3 overlap | Winner correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Model, before qualifying | 41.7% | 51.5% | 0.860 | 3.78 |
| Baseline: recent points | 52.9% | 58.8% | 0.868 | 3.67 |
| Model, after qualifying | 58.8% | 57.4% | 0.878 | 3.33 |
| Baseline: qualifying order | 62.7% | 54.4% | 0.871 | 3.39 |
| Reference: official grid (with penalties) | 64.7% | 51.5% | 0.865 | 3.51 |

Qualifying order (starting grid used where official qualifying is missing):

| Method | Top-3 overlap | Pole correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Qualifying model | 52.5% | 38.2% | 0.897 | 3.28 |
| Baseline: recent qualifying | 57.8% | 39.7% | 0.893 | 3.32 |

## Championship forecasts

Chance given to the eventual champion at four points of each season, on official points (Grand Prix plus sprint). The simulator was tuned on 2022-2024, so only later seasons are a fair test, and one title a year is far too few to prove calibration. Driver scores are averaged over 20 versions of the model. No favourite is named when the top two are within 10 percentage points.

| Season | After race | Title | Champion | Chance given | Forecast favourite |
|---|---|---|---|---|---|
| 2022 | 0 of 22 | driver | max_verstappen | 44% | too close to call: max_verstappen (44%), hamilton (38%) |
| 2022 | 0 of 22 | constructor | red_bull | 54% | red_bull (54%) |
| 2022 | 5 of 22 | driver | max_verstappen | 24% | leclerc (42%) |
| 2022 | 5 of 22 | constructor | red_bull | 30% | ferrari (43%) |
| 2022 | 11 of 22 | driver | max_verstappen | 91% | max_verstappen (91%) |
| 2022 | 11 of 22 | constructor | red_bull | 88% | red_bull (88%) |
| 2022 | 16 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2022 | 16 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2023 | 0 of 22 | driver | max_verstappen | 24% | too close to call: hamilton (26%), max_verstappen (24%) |
| 2023 | 0 of 22 | constructor | red_bull | 22% | mercedes (46%) |
| 2023 | 5 of 22 | driver | max_verstappen | 59% | max_verstappen (59%) |
| 2023 | 5 of 22 | constructor | red_bull | 94% | red_bull (94%) |
| 2023 | 11 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2023 | 11 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2023 | 16 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2023 | 16 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2024 | 0 of 24 | driver | max_verstappen | 53% | max_verstappen (53%) |
| 2024 | 0 of 24 | constructor | mclaren | 13% | red_bull (45%) |
| 2024 | 6 of 24 | driver | max_verstappen | 77% | max_verstappen (77%) |
| 2024 | 6 of 24 | constructor | mclaren | 6% | red_bull (80%) |
| 2024 | 12 of 24 | driver | max_verstappen | 96% | max_verstappen (96%) |
| 2024 | 12 of 24 | constructor | mclaren | 13% | red_bull (78%) |
| 2024 | 18 of 24 | driver | max_verstappen | 91% | max_verstappen (91%) |
| 2024 | 18 of 24 | constructor | mclaren | 88% | mclaren (88%) |
| 2025 | 0 of 24 | driver | norris | 19% | max_verstappen (43%) |
| 2025 | 0 of 24 | constructor | mclaren | 28% | too close to call: mclaren (28%), ferrari (28%) |
| 2025 | 6 of 24 | driver | norris | 29% | piastri (50%) |
| 2025 | 6 of 24 | constructor | mclaren | 94% | mclaren (94%) |
| 2025 | 12 of 24 | driver | norris | 33% | piastri (66%) |
| 2025 | 12 of 24 | constructor | mclaren | 100% | mclaren (100%) |
| 2025 | 18 of 24 | driver | norris | 19% | piastri (80%) |
| 2025 | 18 of 24 | constructor | mclaren | 100% | mclaren (100%) |
| 2026 | 0 of 23 | driver | antonelli | 1% | max_verstappen (47%) |
| 2026 | 0 of 23 | constructor | mercedes | 9% | mclaren (61%) |
| 2026 | 5 of 23 | driver | antonelli | 84% | antonelli (84%) |
| 2026 | 5 of 23 | constructor | mercedes | 80% | mercedes (80%) |
| 2026 | 11 of 23 | driver | antonelli | 88% | antonelli (88%) |
| 2026 | 11 of 23 | constructor | mercedes | 84% | mercedes (84%) |
| 2026 | 17 of 23 | driver | antonelli | 100% | antonelli (100%) |
| 2026 | 17 of 23 | constructor | mercedes | 100% | mercedes (100%) |
