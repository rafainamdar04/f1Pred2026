"""python -m f1 [update|ingest|publish|backtest|eda]

update: sync the calendar, download what is missing, check it, rebuild the site.
Exit codes: 0 fine; 1 published, but results are overdue; 2 data failed a check,
nothing published.
backtest: check the podium model on past seasons, and rewrite docs/backtest.md and the README table.
eda: rebuild only the exploratory charts' data (2021-2026). `update` does this too.
"""
from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone

from f1 import backtest, checks, data, eda, model, publish, schedule, title


README_MARKS = ("<!-- results:start -->", "<!-- results:end -->")


def podium_table(summary: dict) -> list[str]:
    """Model against qualifying position only, averaged over the past races."""
    first, last = summary["seasons"][0], summary["seasons"][-1]
    cell = lambda x, sign="": f"{x['value']:{sign}.2f} ({x['low']:{sign}.2f} to {x['high']:{sign}.2f})"
    lines = [f"{summary['races']} races, {first} to {last}. Each was predicted by a model fitted only on earlier races. "
             "These are not predictions published at the time. In brackets: 95% range from resampling races.", "",
             "| Per race | Podium drivers correct, of 3 | Exact positions correct, of 3 | Log loss (lower is better) |",
             "|---|---|---|---|"]
    for key, label, sign in (("model", "**Podium model**", ""), ("baseline", "Qualifying position only", ""), ("difference", "Difference", "+")):
        lines.append(f"| {label} | " + " | ".join(cell(summary[key][m], sign) for m in backtest.METRICS) + " |")
    return lines


def ablation_table(summary: dict) -> list[str]:
    lines = ["| Input removed | Change in log loss (+ = worse) | Change in podium drivers correct |", "|---|---|---|"]
    for row in summary["without"]:
        loss, drivers = row["log_loss"], row["drivers"]
        lines.append(f"| {row['label']} | {loss['value']:+.3f} ({loss['low']:+.3f} to {loss['high']:+.3f}) | "
                     f"{drivers['value']:+.2f} ({drivers['low']:+.2f} to {drivers['high']:+.2f}) |")
    return lines


def update_readme(summary: dict) -> None:
    path = data.ROOT / "README.md"
    text = path.read_text(encoding="utf-8")
    start, end = README_MARKS
    if start in text and end in text:
        head, tail = text.split(start)[0], text.split(end)[1]
        data.write_text(path, f"{head}{start}\n{chr(10).join(podium_table(summary))}\n{end}{tail}")


def report(summary: dict) -> None:
    """docs/backtest.md and the README table."""
    results = data.load_results()
    chosen = summary["settings_chosen_on"]
    lines = ["# Background check", "", "Regenerate with `python -m f1 backtest`.", "", "## Podium model against qualifying position only", "",
             *podium_table(summary), "",
             "Log loss is the average of minus the logarithm of the chance given to the driver who finished 1st, 2nd and 3rd. "
             f"The shape of the inputs and the penalty were compared on {chosen[0]} to {chosen[-1]}, so those seasons flatter both methods a little.", "",
             "## What each input adds", "", "The model fitted again without one input, compared with the full model on the same races.", "",
             *ablation_table(summary), ""]
    frame = model.build_features(results)
    complete = [y for y, n in results[results.session == "R"].groupby("season")["round"].nunique().items() if n >= 20 and y >= 2022]
    table = title.backtest(frame, title.SEASON_SHOCK, title.SHARPNESS, complete, results=results)
    lines += ["## Championship forecasts", "",
              "Chance given to the eventual champion at four points of each season, on official points "
              "(Grand Prix plus sprint). The simulator was tuned on 2022-2024, and all these seasons have been explored since, "
              "so 2027 is the only untouched test. One title a year is far too few to prove calibration. "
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
    frame = eda.load_frame(table)  # 2021-2026, shared by the check and the charts
    check = backtest.check(frame)
    publish.Site(now).build(check, eda.payload(table, frame))
    report(check)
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
        check = backtest.check(eda.load_frame())
        data.write_text(publish.OUT / "podium-check.json", json.dumps(check, ensure_ascii=False, allow_nan=False))
        report(check)
    if command == "eda":
        eda.write()
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:2]))
