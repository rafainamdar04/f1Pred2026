"""Keep the season file's calendar in step with Jolpica's official schedule.

Until Jolpica publishes the season, the season file (taken from formula1.com) is
used as it is. Once it does, rounds, dates and session times follow Jolpica.
Races are matched by circuit, never by round number, because rounds shift when a
race is added or cancelled. When they shift, stored predictions and this
season's results are renumbered with them, and a cancelled race's predictions
are moved aside, so nothing is scored against the wrong race.
"""
from __future__ import annotations

import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pandas as pd

from f1 import data

CHECK_EVERY = timedelta(days=7)  # same as f1.due.CALENDAR_EVERY
SESSIONS = {"Qualifying": "quali_start_utc", "Sprint": "sprint_start_utc",
            "SprintQualifying": "sprint_quali_start_utc", "SprintShootout": "sprint_quali_start_utc"}


def _utc(day: str, time: str | None) -> str | None:
    return f"{day}T{time.rstrip('Z')}+00:00" if time else None


def _match(race: dict, candidates: list[dict]) -> dict | None:
    same = [c for c in candidates if c["circuit_id"] == race["Circuit"]["circuitId"]]
    if not same:
        return None
    day = date.fromisoformat(race["date"])
    return min(same, key=lambda c: abs((date.fromisoformat(c["date"]) - day).days))


def sync(get=data._get, now: datetime | None = None, store: Path | None = None) -> list[str]:
    """Update the calendar from Jolpica. Returns a note for every change."""
    now = now or datetime.now(timezone.utc)
    season = data.load_season()
    year = season["season"]
    manifest = data.load_manifest()
    checked = manifest.get("calendar_checked_at")
    if not checked or now - datetime.fromisoformat(checked) >= CHECK_EVERY:
        # recorded weekly only, so runs in between (waiting for results) change nothing and commit nothing
        manifest["calendar_checked_at"] = now.isoformat(timespec="seconds")
    schedule = data.fetch_schedule(year, get)
    if not schedule:
        data.save_manifest(manifest)
        return [f"Jolpica has no {year} calendar yet; using the season file"]

    sprints_published = any("Sprint" in r for r in schedule)
    unmatched = list(season["races"])
    races, renumber, notes = [], {}, []
    for jr in schedule:
        old = _match(jr, unmatched)
        if old:
            unmatched.remove(old)
        race = dict(old or {"short": jr["Circuit"]["circuitId"][:3].upper(), "is_sprint": False,
                            "sprint_start_utc": None, "sprint_quali_start_utc": None})
        race.pop("cancelled", None)
        race.update({"round": int(jr["round"]), "name": jr["raceName"], "circuit_id": jr["Circuit"]["circuitId"],
                     "date": jr["date"]})
        race["race_start_utc"] = _utc(jr["date"], jr.get("time")) or race.get("race_start_utc")
        for key, field in SESSIONS.items():
            if jr.get(key, {}).get("time"):
                race[field] = _utc(jr[key]["date"], jr[key]["time"])
        if sprints_published:
            race["is_sprint"] = "Sprint" in jr
            if not race["is_sprint"]:
                race["sprint_start_utc"] = race["sprint_quali_start_utc"] = None
        if not old:
            notes.append(f"new race: round {race['round']} {race['name']}")
        elif old["round"] != race["round"]:
            renumber[old["round"]] = race["round"]
            notes.append(f"{race['name']} moved from round {old['round']} to {race['round']}")
        races.append(race)
    newly_cancelled = [r["round"] for r in unmatched if not r.get("cancelled")]
    for old in unmatched:
        if not old.get("cancelled"):
            notes.append(f"cancelled: {old['name']} (was round {old['round']})")
        races.append({**old, "cancelled": True})

    if renumber or newly_cancelled:
        _renumber_store(store or data.DATA / "predictions" / str(year), renumber, newly_cancelled)
        _renumber_results(year, renumber)
    if notes or races != season["races"]:
        data.save_season({**season, "races": races})
    data.save_manifest(manifest)
    return notes


def _renumber_store(store: Path, renumber: dict[int, int], cancelled: list[int]) -> None:
    if not store.exists():
        return
    files = sorted(store.glob("round_*_*.json"))
    staged = []
    for file in files:
        rnd, mode = int(file.name[6:8]), file.stem[9:]
        if rnd in cancelled:
            target = store / "cancelled" / file.name
            target.parent.mkdir(exist_ok=True)
            file.replace(target)
        elif rnd in renumber:
            temp = file.with_name(file.name + ".moving")
            file.replace(temp)
            staged.append((temp, renumber[rnd], mode))
    for temp, rnd, mode in staged:
        payload = json.loads(temp.read_text(encoding="utf-8"))
        payload["round"] = rnd
        for row in payload.get("rows", []):
            if "round" in row:
                row["round"] = rnd
        data.write_text(store / f"round_{rnd:02d}_{mode}.json", json.dumps(payload, indent=1, ensure_ascii=False))
        temp.unlink()


def _renumber_results(year: int, renumber: dict[int, int]) -> None:
    if not renumber:
        return
    if data.RESULTS.exists():
        table = data.load_results()
        mine = table.season == year
        table.loc[mine, "round"] = table.loc[mine, "round"].replace(renumber)
        data.save_results(table)
    quali = data.DATA / "qualifying.csv"
    if quali.exists():
        frame = pd.read_csv(quali)
        mine = frame.season == year
        frame.loc[mine, "round"] = frame.loc[mine, "round"].replace(renumber)
        data.write_text(quali, frame.to_csv(index=False))


# ── past seasons ───────────────────────────────────────────────────────────
def archive_file(year: int) -> Path:
    return data.DATA / "archive" / f"season_{year}.json"


def archived_seasons(store: Path | None = None) -> list[int]:
    """Past seasons with predictions the site published, newest first."""
    current = data.load_season()["season"]
    store = Path(store or data.DATA / "predictions")
    years = [int(p.name) for p in store.iterdir() if p.is_dir() and p.name.isdigit()] if store.exists() else []
    return sorted((y for y in years if y < current), reverse=True)


def load_archive(year: int) -> dict:
    return json.loads(archive_file(year).read_text(encoding="utf-8"))


def ensure_archives(get=data._get) -> list[str]:
    """Write the calendar and line-up of each past season that has predictions but no archive file yet."""
    notes = []
    table = None
    for year in archived_seasons():
        if archive_file(year).exists():
            continue
        table = data.load_results() if table is None else table
        shorts = {r["circuit_id"]: r["short"] for r in data.load_season()["races"]}
        races = []
        for jr in data.fetch_schedule(year, get):
            short = shorts.get(jr["Circuit"]["circuitId"]) or jr["raceName"].split()[0][:3].upper()
            race = {"round": int(jr["round"]), "name": jr["raceName"], "short": short,
                    "circuit_id": jr["Circuit"]["circuitId"], "date": jr["date"], "is_sprint": "Sprint" in jr,
                    "sprint_quali_start_utc": None, "sprint_start_utc": None,
                    "quali_start_utc": None, "race_start_utc": _utc(jr["date"], jr.get("time"))}
            for key, field in SESSIONS.items():
                if jr.get(key, {}).get("time"):
                    race[field] = _utc(jr[key]["date"], jr[key]["time"])
            races.append(race)
        season_rows = table[table.season == year].sort_values(["round", "session"])
        latest = season_rows.groupby("driver_id").last().reset_index()
        drivers = [{"driver_id": r.driver_id, "driver_name": r.driver_name, "constructor_id": r.constructor_id,
                    "constructor_name": r.constructor_name, "driver_number": None} for r in latest.itertuples()]
        data.write_text(archive_file(year), json.dumps({"season": year, "archived": True, "races": races,
                                                         "drivers": drivers}, indent=1, ensure_ascii=False) + "\n")
        notes.append(f"archived the {year} calendar ({len(races)} races) and line-up ({len(drivers)} drivers)")
    return notes
