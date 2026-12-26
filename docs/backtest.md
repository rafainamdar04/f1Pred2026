# Backtest

Each race is predicted by a model trained only on earlier races. Model settings were compared on the tuning seasons only. Regenerate with `python -m f1 backtest`.

## Held out: 2025 onwards (47 races)

| Method | Top-3 overlap | Winner correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Model, before qualifying | 53.9% | 36.2% | 0.858 | 3.87 |
| Baseline: recent points | 53.9% | 21.3% | 0.844 | 4.00 |
| Model, after qualifying | 70.2% | 51.1% | 0.885 | 3.30 |
| Baseline: starting grid | 67.4% | 66.0% | 0.888 | 3.44 |

Qualifying order (starting grid used where official qualifying is missing):

| Method | Top-3 overlap | Pole correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Qualifying model | 51.8% | 19.1% | 0.908 | 3.04 |
| Baseline: recent qualifying | 53.9% | 19.1% | 0.909 | 2.99 |

## Tuning seasons (68 races)

| Method | Top-3 overlap | Winner correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Model, before qualifying | 43.6% | 51.5% | 0.864 | 3.78 |
| Baseline: recent points | 52.9% | 58.8% | 0.868 | 3.67 |
| Model, after qualifying | 59.3% | 60.3% | 0.881 | 3.25 |
| Baseline: starting grid | 64.7% | 51.5% | 0.865 | 3.51 |

Qualifying order (starting grid used where official qualifying is missing):

| Method | Top-3 overlap | Pole correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Qualifying model | 52.0% | 38.2% | 0.896 | 3.26 |
| Baseline: recent qualifying | 57.8% | 39.7% | 0.893 | 3.32 |

## Championship forecasts

Chance given to the eventual champion at four points of each season, on official points (Grand Prix plus sprint). The simulator was tuned on 2022-2024, so only later seasons are a fair test, and one title a year is far too few to prove calibration.

| Season | After race | Title | Champion | Chance given | Forecast favourite |
|---|---|---|---|---|---|
| 2022 | 0 of 22 | driver | max_verstappen | 35% | hamilton (43%) |
| 2022 | 0 of 22 | constructor | red_bull | 52% | red_bull (52%) |
| 2022 | 5 of 22 | driver | max_verstappen | 36% | max_verstappen (36%) |
| 2022 | 5 of 22 | constructor | red_bull | 41% | red_bull (41%) |
| 2022 | 11 of 22 | driver | max_verstappen | 92% | max_verstappen (92%) |
| 2022 | 11 of 22 | constructor | red_bull | 89% | red_bull (89%) |
| 2022 | 16 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2022 | 16 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2023 | 0 of 22 | driver | max_verstappen | 24% | hamilton (30%) |
| 2023 | 0 of 22 | constructor | red_bull | 29% | mercedes (40%) |
| 2023 | 5 of 22 | driver | max_verstappen | 56% | max_verstappen (56%) |
| 2023 | 5 of 22 | constructor | red_bull | 94% | red_bull (94%) |
| 2023 | 11 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2023 | 11 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2023 | 16 of 22 | driver | max_verstappen | 100% | max_verstappen (100%) |
| 2023 | 16 of 22 | constructor | red_bull | 100% | red_bull (100%) |
| 2024 | 0 of 24 | driver | max_verstappen | 50% | max_verstappen (50%) |
| 2024 | 0 of 24 | constructor | mclaren | 12% | red_bull (44%) |
| 2024 | 6 of 24 | driver | max_verstappen | 73% | max_verstappen (73%) |
| 2024 | 6 of 24 | constructor | mclaren | 6% | red_bull (79%) |
| 2024 | 12 of 24 | driver | max_verstappen | 95% | max_verstappen (95%) |
| 2024 | 12 of 24 | constructor | mclaren | 15% | red_bull (76%) |
| 2024 | 18 of 24 | driver | max_verstappen | 91% | max_verstappen (91%) |
| 2024 | 18 of 24 | constructor | mclaren | 88% | mclaren (88%) |
| 2025 | 0 of 24 | driver | norris | 19% | max_verstappen (42%) |
| 2025 | 0 of 24 | constructor | mclaren | 28% | ferrari (29%) |
| 2025 | 6 of 24 | driver | norris | 31% | piastri (49%) |
| 2025 | 6 of 24 | constructor | mclaren | 93% | mclaren (93%) |
| 2025 | 12 of 24 | driver | norris | 42% | piastri (56%) |
| 2025 | 12 of 24 | constructor | mclaren | 100% | mclaren (100%) |
| 2025 | 18 of 24 | driver | norris | 18% | piastri (80%) |
| 2025 | 18 of 24 | constructor | mclaren | 100% | mclaren (100%) |
| 2026 | 0 of 23 | driver | antonelli | 1% | max_verstappen (43%) |
| 2026 | 0 of 23 | constructor | mercedes | 9% | mclaren (64%) |
| 2026 | 5 of 23 | driver | antonelli | 88% | antonelli (88%) |
| 2026 | 5 of 23 | constructor | mercedes | 84% | mercedes (84%) |
| 2026 | 11 of 23 | driver | antonelli | 87% | antonelli (87%) |
| 2026 | 11 of 23 | constructor | mercedes | 82% | mercedes (82%) |
| 2026 | 17 of 23 | driver | antonelli | 100% | antonelli (100%) |
| 2026 | 17 of 23 | constructor | mercedes | 100% | mercedes (100%) |
