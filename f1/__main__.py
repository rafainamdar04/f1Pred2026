"""python -m f1 [update|ingest|publish|backtest]"""
from __future__ import annotations

import sys

from f1 import backtest, data, model, publish, title


def report(scores=None) -> None:
    results = data.load_results()
    summary = backtest.summarise(backtest.walk_forward(results) if scores is None else scores)
    lines = ["# Backtest", "",
             "Each race is predicted by a model trained only on earlier races. Model settings were compared on "
             "the tuning seasons only. Regenerate with `python -m f1 backtest`.", ""]
    names = {"prequali": "Model, before qualifying", "form_baseline": "Baseline: recent points",
             "postquali": "Model, after qualifying", "grid_baseline": "Baseline: starting grid"}
    for key, heading in (("held_out", f"Held out: {summary['held_out_seasons']} ({summary['held_out_races']} races)"),
                       ("tuning", f"Tuning seasons ({summary['tuning_races']} races)")):
        lines += [f"## {heading}", "", "| Method | Top-3 overlap | Winner correct | NDCG@10 | Mean position error |",
                  "|---|---|---|---|---|"]
        for model_id, label in names.items():
            m = summary[key][model_id]
            lines.append(f"| {label} | {m['top3_hit']:.1%} | {m['p1_hit']:.1%} | {m['ndcg']:.3f} | {m['mae']:.2f} |")
        lines += ["", "Qualifying order (starting grid used where official qualifying is missing):", "",
                  "| Method | Top-3 overlap | Pole correct | NDCG@10 | Mean position error |", "|---|---|---|---|---|"]
        for model_id, label in (("qualifying", "Qualifying model"), ("quali_form_baseline", "Baseline: recent qualifying")):
            m = summary[key][model_id]
            lines.append(f"| {label} | {m['top3_hit']:.1%} | {m['p1_hit']:.1%} | {m['ndcg']:.3f} | {m['mae']:.2f} |")
        lines.append("")
    frame = model.build_features(results)
    complete = [y for y, n in results[results.session == "R"].groupby("season")["round"].nunique().items() if n >= 20 and y >= 2022]
    table = title.backtest(frame, title.SEASON_SHOCK, title.SHARPNESS, complete)
    lines += ["## Championship forecasts", "",
              "Chance given to the eventual champion at four points of each season. Champions here are decided on "
              "Grand Prix points only. The simulator was tuned on 2022-2024, so only later seasons are a fair test, "
              "and one title a year is far too few to prove calibration.", "",
              "| Season | After race | Title | Champion | Chance given | Forecast favourite |", "|---|---|---|---|---|---|"]
    for r in table.itertuples():
        lines.append(f"| {r.season} | {r.after} of {r.of} | {r.title} | {r.champion} | {r.chance_given:.0%} | "
                     f"{r.favourite} ({r.favourite_chance:.0%}) |")
    lines.append("")
    out = data.ROOT / "docs" / "backtest.md"
    out.parent.mkdir(exist_ok=True)
    out.write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines))


def main(command: str = "update") -> int:
    if command not in ("update", "ingest", "publish", "backtest"):
        print(__doc__)
        return 2
    if command in ("update", "ingest"):
        data.ingest()
    if command in ("update", "publish"):
        scores = backtest.walk_forward(data.load_results())  # shared by the site and the report
        site = publish.Site()
        site.build(scores)
        if command == "update":
            report(scores)
        stale = site.stale_rounds()
        if stale:
            print(f"::error::no results for finished rounds {stale}")
            return 1
    if command == "backtest":
        report()
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:2]))
