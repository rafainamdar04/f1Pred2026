# Background check

Regenerate with `python -m f1 backtest`.

## Podium model against qualifying position only

115 races, 2022 to 2026. Each was predicted by a model fitted only on earlier races. These are not predictions published at the time. In brackets: 95% range from resampling races.

| Per race | Podium drivers correct, of 3 | Exact positions correct, of 3 | Log loss (lower is better) |
|---|---|---|---|
| **Podium model** | 1.98 (1.85 to 2.11) | 1.07 (0.91 to 1.23) | 1.76 (1.67 to 1.86) |
| Qualifying position only | 1.92 (1.80 to 2.04) | 0.97 (0.83 to 1.12) | 1.95 (1.86 to 2.04) |
| Difference | +0.06 (-0.03 to +0.16) | +0.10 (-0.07 to +0.26) | -0.19 (-0.25 to -0.13) |

Log loss is the average of minus the logarithm of the chance given to the driver who finished 1st, 2nd and 3rd. The shape of the inputs and the penalty were compared on 2022 to 2024, so those seasons flatter both methods a little.

## What each input adds

The model fitted again without one input, compared with the full model on the same races.

| Input removed | Change in log loss (+ = worse) | Change in podium drivers correct |
|---|---|---|
| Qualifying position | +0.124 (+0.071 to +0.183) | -0.08 (-0.15 to -0.01) |
| Gap to pole | -0.008 (-0.027 to +0.006) | +0.03 (-0.01 to +0.08) |
| Driver form | +0.040 (+0.017 to +0.061) | -0.05 (-0.11 to +0.01) |
| Team form | +0.004 (-0.016 to +0.024) | -0.01 (-0.07 to +0.05) |
| Qualifying surprise | -0.002 (-0.009 to +0.005) | +0.00 (-0.05 to +0.05) |

## Championship forecasts

Chance given to the eventual champion at four points of each season, on official points (Grand Prix plus sprint). The simulator was tuned on 2022-2024, and all these seasons have been explored since, so 2027 is the only untouched test. One title a year is far too few to prove calibration. Driver scores are averaged over 20 versions of the model. No favourite is named when the top two are within 10 percentage points.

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
