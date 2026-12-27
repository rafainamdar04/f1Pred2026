"""python -m f1 [update|ingest|publish|backtest|eda]

update: sync the calendar, download what is missing, check it, rebuild the site.
Exit codes: 0 fine; 1 published, but results are overdue; 2 data failed a check,
nothing published.
backtest: check the podium model on past seasons, and refresh docs/backtest.md and the numbers in the README and docs/report.md.
eda: rebuild only the exploratory charts' data (2021-2026). `update` does this too.
"""
from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone

from f1 import backtest, checks, data, eda, model, publish, schedule, title


def podium_table(summary: dict, short: bool = False) -> list[str]:
    """The models against qualifying position only: all past races, then the earlier and the later seasons (differences only if `short`)."""
    span = lambda seasons: f"{seasons[0]}-{seasons[-1]}"
    cell = lambda x, sign="": f"{x['value']:{sign}.2f} ({x['low']:{sign}.2f} to {x['high']:{sign}.2f})"
    small = " and ".join(x.lower() for x in summary["small_inputs"])
    lines = [f"{summary['races']} races, {span(summary['seasons'])}. Each was predicted by a model fitted only on earlier races. "
             "These are not predictions published at the time. In brackets: 95% range from resampling races.", "",
             "| Races | Model | Podium drivers correct, of 3 | Exact positions correct, of 3 | Typical chance given to the real result | Log loss (lower is better) |",
             "|---|---|---|---|---|---|"]
    for part in (summary, *summary["periods"]):
        where = f"{'All, ' if part is summary else ''}{span(part['seasons'])} ({part['races']})"
        for key, label in () if short and part is not summary else (("model", "**Podium model**"), ("small", f"Only {small}"), ("baseline", "Qualifying position only")):
            x = part[key]
            lines.append(f"| {where} | {label} | {cell(x['drivers'])} | {cell(x['exact'])} | {x['typical_chance']:.0%} | {cell(x['log_loss'])} |")
        d = part["difference"]
        lines.append(f"| {where} | Podium model minus qualifying | {cell(d['drivers'], '+')} | {cell(d['exact'], '+')} | | {cell(d['log_loss'], '+')} |")
    return lines


def ablation_table(summary: dict) -> list[str]:
    lines = ["| Input removed | Change in log loss (+ = worse) | Change in podium drivers correct |", "|---|---|---|"]
    for row in summary["without"]:
        loss, drivers = row["log_loss"], row["drivers"]
        lines.append(f"| {row['label']} | {loss['value']:+.3f} ({loss['low']:+.3f} to {loss['high']:+.3f}) | "
                     f"{drivers['value']:+.2f} ({drivers['low']:+.2f} to {drivers['high']:+.2f}) |")
    return lines


def fill(name: str, blocks: dict[str, list[str]]) -> None:
    """Refresh the generated parts of a document, `<!-- key:start -->` to `<!-- key:end -->`. The text around them is written by hand."""
    path = data.ROOT / name
    text = path.read_text(encoding="utf-8") if path.exists() else ""
    for key, lines in blocks.items():
        start, end = f"<!-- {key}:start -->", f"<!-- {key}:end -->"
        if start in text and end in text:
            head, rest = text.split(start, 1)
            text = f"{head}{start}\n{chr(10).join(lines)}\n{end}{rest.split(end, 1)[1]}"
    if text:
        data.write_text(path, text)


def title_lines(forecast: dict) -> list[str]:
    lines = [f"Form through the {forecast['form_through']}, {forecast['races_remaining']} races to go, {forecast['simulations']:,} simulated seasons.", "",
             "| Title | Chance (points range covering 80% of simulated seasons) | Verdict |", "|---|---|---|"]
    for board, key in (("drivers", "driver_name"), ("constructors", "constructor_name")):
        verdict = forecast["verdict"][board]
        top = ", ".join(f"{r[key]} {r['chance']:.0%} ({r['low']} to {r['high']})" for r in forecast[board][:3])
        lines.append(f"| {board.capitalize()} | {top} | {'Too close to call: ' if verdict['too_close'] else 'Favourite: '}{' and '.join(verdict['leaders'])} |")
    return lines


def preseason_line(record: dict) -> str:
    often = "has often been wrong" if record["favourite_missed"] >= record["titles"] / 3 else "has sometimes been wrong"
    return (f"The forecast made before a season starts {often}: replayed on {record['seasons'][0]} to {record['seasons'][-1]}, "
            f"its favourite missed {record['favourite_missed']} of {record['titles']} titles.")


def documents() -> None:
    """Copy the published numbers into the README and docs/report.md."""
    read = lambda name: json.loads((publish.OUT / f"{name}.json").read_text(encoding="utf-8"))
    check, charts, forecast, live = read("podium-check"), read("eda"), read("title-forecast"), read("podium-score")
    say = check["answer"]
    before = check["preseason"]
    findings = lambda part: [f"- **{c['title']}.** {c['finding']}" for c in charts["charts"].values() if c["part"] == part and "finding" in c]
    blocks = {"answer": [f"**{say['sentence']}**", "", *(f"- {point}" for point in say["points"])], "results": podium_table(check, short=True), "inputs": ablation_table(check),
              "data": [f"The data covers {charts['races']} Grands Prix from {charts['seasons'][0]} to {charts['seasons'][-1]}."],
              "podium-findings": findings("A"), "title-findings": findings("B"), "title": title_lines(forecast), "preseason": [f"- **Pre-season forecasts are weak.** {preseason_line(before)}"],
              "live": [live["answer"] or f"{live['message']}. No {live['season']} race has been scored yet."]}
    for name in ("README.md", "docs/report.md"):
        fill(name, blocks)


def title_check(results=None):
    """Past titles forecast from several points in each season."""
    results = data.load_results() if results is None else results
    complete = [y for y, n in results[results.session == "R"].groupby("season")["round"].nunique().items() if n >= 20 and y >= 2022]
    return title.backtest(model.build_features(results), title.SEASON_SHOCK, title.SHARPNESS, complete, results=results)


def report(summary: dict, table) -> None:
    """docs/backtest.md, and the numbers in the README and docs/report.md."""
    chosen = summary["settings_chosen_on"]
    lines = ["# Background check", "", "Regenerate with `python -m f1 backtest`.", "", "## Podium model against qualifying position only", "",
             *podium_table(summary), "",
             "The typical chance is what the model usually gave the driver who really finished 1st, 2nd or 3rd. Log loss is the same thing on another scale: "
             "the average of minus the logarithm of that chance, so lower is better. "
             f"The shape of the inputs and the penalty were compared on {chosen[0]} to {chosen[-1]}, so those seasons flatter both methods a little.", "",
             "## What each input adds", "", "The model fitted again without one input, compared with the full model on the same races.", "",
             *ablation_table(summary), ""]
    lines += ["## Championship forecasts", "",
              "Chance given to the eventual champion at four points of each season, on official points "
              "(Grand Prix plus sprint). The simulator was tuned on 2022-2024, and all these seasons have been explored since, "
              "so 2027 is the only untouched test. One title a year is far too few to prove calibration. "
              f"{preseason_line(summary['preseason'])} "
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
    documents()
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
    titles = title_check(table)
    check = {**backtest.check(frame), "preseason": title.preseason_record(titles)}
    publish.Site(now).build(check, eda.payload(table, frame))
    report(check, titles)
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
        titles = title_check()
        check = {**backtest.check(eda.load_frame()), "preseason": title.preseason_record(titles)}
        data.write_text(publish.OUT / "podium-check.json", json.dumps(check, ensure_ascii=False, allow_nan=False))
        report(check, titles)
    if command == "eda":
        eda.write()
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:2]))
