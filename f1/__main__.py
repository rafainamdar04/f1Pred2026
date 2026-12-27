"""python -m f1 [update|ingest|publish|backtest|eda]

update: sync the calendar, download what is missing, check it, rebuild the site.
Exit codes: 0 fine; 1 published, but results are overdue; 2 data failed a check,
nothing published.
eda: rebuild only the exploratory charts' data (2021-2026). `update` does this too.
"""
from __future__ import annotations

import os
import sys
from datetime import datetime, timezone

from f1 import backtest, checks, data, eda, model, publish, schedule, title


README_MARKS = ("<!-- results:start -->", "<!-- results:end -->")


def readme_results(summary: dict) -> str:
    """The README's results table: held-out seasons only, from the same summary as docs/backtest.md."""
    years = ", ".join(str(y) for y in summary["held_out_years"])
    lines = [f"Backtest on held-out seasons ({years}, {summary['held_out_races']} races). These are past races replayed "
             "in order, not predictions published at the time.", "",
             "| Predicting | Method | Top-3 overlap | Winner / pole correct | NDCG@10 | Mean position error |",
             "|---|---|---|---|---|---|"]
    for stage, method, model_id in (("Race, before qualifying", "**Model**", "prequali"), ("", "Recent points", "form_baseline"),
                                    ("Race, after qualifying", "**Model**", "postquali"), ("", "Qualifying order", "quali_order_baseline"),
                                    ("", "Official grid, for reference", "grid_baseline"),
                                    ("Qualifying", "**Model**", "qualifying"), ("", "Recent qualifying", "quali_form_baseline")):
        m = summary["held_out"][model_id]
        lines.append(f"| {stage} | {method} | {m['top3_hit']:.1%} | {m['p1_hit']:.1%} | {m['ndcg']:.3f} | {m['mae']:.2f} |")
    return "\n".join(lines)


def update_readme(summary: dict) -> None:
    path = data.ROOT / "README.md"
    text = path.read_text(encoding="utf-8")
    start, end = README_MARKS
    if start in text and end in text:
        head, tail = text.split(start)[0], text.split(end)[1]
        data.write_text(path, f"{head}{start}\n{readme_results(summary)}\n{end}{tail}")


def report(scores=None) -> None:
    results = data.load_results()
    summary = backtest.summarise(backtest.walk_forward(results) if scores is None else scores)
    lines = ["# Backtest", "",
             "Each race is predicted by a model trained only on earlier races. Model settings were compared on "
             "the tuning seasons only. After qualifying, the model and its baseline both use the qualifying order "
             "(the official grid only where qualifying is missing). The official grid is a reference: it includes "
             "penalties that are not known when a live prediction is made. Regenerate with `python -m f1 backtest`.", ""]
    names = {"prequali": "Model, before qualifying", "form_baseline": "Baseline: recent points",
             "postquali": "Model, after qualifying", "quali_order_baseline": "Baseline: qualifying order",
             "grid_baseline": "Reference: official grid (with penalties)"}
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
    table = title.backtest(frame, title.SEASON_SHOCK, title.SHARPNESS, complete, results=results)
    lines += ["## Championship forecasts", "",
              "Chance given to the eventual champion at four points of each season, on official points "
              "(Grand Prix plus sprint). The simulator was tuned on 2022-2024, so only later seasons are a fair test, "
              "and one title a year is far too few to prove calibration. "
              f"Driver scores are averaged over {len(title.SEEDS)} versions of the model. No favourite is named when the top two "
              f"are within {title.CLOSE_MARGIN * 100:.0f} percentage points.", "",
              "| Season | After race | Title | Champion | Chance given | Forecast favourite |", "|---|---|---|---|---|---|"]
    named = lambda pairs: ", ".join(f"{name} ({chance:.0%})" for name, chance in pairs)
    for r in table.itertuples():
        lines.append(f"| {r.season} | {r.after} of {r.of} | {r.title} | {r.champion} | {r.chance_given:.0%} | "
                     f"{'too close to call: ' if len(r.favourites) > 1 else ''}{named(r.favourites)} |")
    lines.append("")
    out = data.ROOT / "docs" / "backtest.md"
    out.parent.mkdir(exist_ok=True)
    out.write_text("\n".join(lines), encoding="utf-8")
    update_readme(summary)
    print("\n".join(lines))


def _output(**values) -> None:
    """Tell the GitHub Actions workflow what happened."""
    path = os.getenv("GITHUB_OUTPUT")
    if path:
        with open(path, "a", encoding="utf-8") as f:
            f.writelines(f"{k}={str(v).lower()}\n" for k, v in values.items())


def _record(table, now: datetime, standings_round: int) -> None:
    """What this season already has, for the hourly `python -m f1.due` check."""
    season, manifest = data.load_season(), data.load_manifest()
    year = season["season"]
    current = table[table.season == year]
    quali = data.load_qualifying(year)
    rounds = {}
    for race in data.active_races(season):
        n = race["round"]
        got = {"R": bool(((current["round"] == n) & (current.session == "R")).any()),
               "S": bool(((current["round"] == n) & (current.session == "S")).any()),
               "Q": bool((quali["round"] == n).any())}
        rounds[str(n)] = {k: v for k, v in got.items() if v}
    previous = manifest.get("current", {}) if manifest.get("current", {}).get("season") == year else {}
    manifest["current"] = {"season": year, "rounds": rounds,  # no timestamp: a run that finds nothing new commits nothing
                           "standings_round": max(standings_round, previous.get("standings_round", 0))}
    data.save_manifest(manifest)


def update(now: datetime | None = None) -> int:
    now = now or datetime.now(timezone.utc)
    try:
        for note in schedule.sync(now=now):
            print(f"[calendar] {note}")
        table = data.ingest(now=now)
        for note in schedule.ensure_archives():
            print(f"[archive] {note}")
        season = data.load_season()
        official = data.fetch_standings(season["season"])
    except data.DataError as error:
        # seasons verified before the failure are saved, so commit that progress; the site is untouched
        print(f"::error::{error}")
        _output(commit=True)
        return 2
    errors = checks.season_file(season)
    found, warnings = checks.results(table, season, data.load_qualifying(season["season"]), now)
    errors += found
    standing_errors, standing_warnings, confirmed = checks.standings(table, season, official, now)
    warnings += standing_warnings
    for line in warnings:
        print(f"::warning::{line}")
    # Late results and points that disagree with the official standings fail the job (you get an email),
    # but the site is still rebuilt so no prediction misses its window. Broken data blocks everything.
    overdue = [e for e in errors if "3 days" in e] + standing_errors
    blocking = [e for e in errors if e not in overdue]
    if blocking:
        for line in blocking:
            print(f"::error::{line}")
        _output(commit=False)
        return 2
    scores = backtest.walk_forward(table)  # shared by the site and the report
    publish.Site(now).build(scores, charts=eda.payload(table))
    report(scores)
    _record(table, now, confirmed)
    _output(commit=True)
    for line in overdue:
        print(f"::error::{line}")
    return 1 if overdue else 0


def main(command: str = "update") -> int:
    if command not in ("update", "ingest", "publish", "backtest", "eda"):
        print(__doc__)
        return 2
    if command == "update":
        return update()
    if command == "ingest":
        data.ingest()
    if command == "publish":
        publish.Site().build()
    if command == "backtest":
        report()
    if command == "eda":
        eda.write()
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:2]))
