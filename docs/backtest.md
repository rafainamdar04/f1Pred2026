# Backtest

Each race is predicted by a model trained only on earlier races. Model settings were compared on the tuning seasons only. Regenerate with `python -m f1 backtest`.

## Held out: 2025 onwards (34 races)

| Method | Top-3 overlap | Winner correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Model, before qualifying | 53.9% | 26.5% | 0.824 | 4.30 |
| Baseline: recent points | 53.9% | 14.7% | 0.817 | 4.30 |
| Model, after qualifying | 69.6% | 38.2% | 0.874 | 3.49 |
| Baseline: starting grid | 70.6% | 67.6% | 0.885 | 3.44 |

## Tuning seasons (68 races)

| Method | Top-3 overlap | Winner correct | NDCG@10 | Mean position error |
|---|---|---|---|---|
| Model, before qualifying | 50.0% | 51.5% | 0.865 | 3.71 |
| Baseline: recent points | 52.5% | 58.8% | 0.870 | 3.67 |
| Model, after qualifying | 60.8% | 57.4% | 0.881 | 3.27 |
| Baseline: starting grid | 64.7% | 51.5% | 0.865 | 3.51 |
