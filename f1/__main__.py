"""python -m f1 [update|ingest|publish|backtest]"""
from __future__ import annotations

import sys

from f1 import backtest, data, publish


def report() -> None:
    summary = backtest.summarise(backtest.walk_forward(data.load_results()))
    lines = ["# Backtest", "",
             "Each race is predicted by a model trained only on earlier races. Model settings were compared on "
             "the tuning seasons only. Regenerate with `python -m f1 backtest`.", ""]
    names = {"prequali": "Model, before qualifying", "form_baseline": "Baseline: recent points",
             "postquali": "Model, after qualifying", "grid_baseline": "Baseline: starting grid"}
    for key, title in (("held_out", f"Held out: {summary['held_out_seasons']} ({summary['held_out_races']} races)"),
                       ("tuning", f"Tuning seasons ({summary['tuning_races']} races)")):
        lines += [f"## {title}", "", "| Method | Top-3 overlap | Winner correct | NDCG@10 | Mean position error |",
                  "|---|---|---|---|---|"]
        for model_id, label in names.items():
            m = summary[key][model_id]
            lines.append(f"| {label} | {m['top3_hit']:.1%} | {m['p1_hit']:.1%} | {m['ndcg']:.3f} | {m['mae']:.2f} |")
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
        site = publish.Site()
        site.build()
        if command == "update":
            report()
        stale = site.stale_rounds()
        if stale:
            print(f"::error::no results for finished rounds {stale}")
            return 1
    if command == "backtest":
        report()
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:2]))
