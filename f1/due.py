"""python -m f1.due: is there anything for the update job to do? Downloads nothing.

Prints `due=true` or `due=false` (for $GITHUB_OUTPUT) and the reasons on stderr.
Uses only the standard library so the hourly check finishes in seconds.
"""
from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = Path(os.getenv("F1_DATA_DIR", ROOT / "data_ref"))
FIRST_SEASON = 2021          # same as f1.data.FIRST_SEASON (checked by a test)
CALENDAR_EVERY = timedelta(days=7)
SESSION_LENGTH = {"sprint": timedelta(hours=1), "quali": timedelta(hours=1), "race": timedelta(hours=2)}
KEEP_SHOWING = timedelta(hours=24)  # a race stays "current" this long after its start if results are late


def _time(value: str) -> datetime:
    return datetime.fromisoformat(value)


def freeze_time(race: dict) -> datetime:
    """When the before-the-weekend predictions freeze: sprint qualifying on sprint weekends, else qualifying."""
    return _time(race["sprint_quali_start_utc"] if race.get("is_sprint") else race["quali_start_utc"])


def current_race(races: list[dict], finished: set[int], now: datetime) -> dict | None:
    """The race the site is about: the next one, or the one just run until its result is in (or a day has passed)."""
    for race in races:
        if race["round"] not in finished and now < _time(race["race_start_utc"]) + KEEP_SHOWING:
            return race
    return None


def reasons(now: datetime, season: dict, manifest: dict, stored: set[str]) -> list[str]:
    out = []
    year = season["season"]
    for y in range(FIRST_SEASON, year):
        if manifest.get("seasons", {}).get(str(y), {}).get("status") != "verified":
            out.append(f"{y} is not downloaded and verified yet")
    checked = manifest.get("calendar_checked_at")
    if not checked or now - _time(checked) > CALENDAR_EVERY:
        out.append("weekly calendar check")

    current = manifest.get("current", {})
    have = current.get("rounds", {}) if current.get("season") == year else {}
    races = sorted((r for r in season["races"] if not r.get("cancelled")), key=lambda r: r["round"])
    finished = {r["round"] for r in races if have.get(str(r["round"]), {}).get("R")}
    for race in races:
        got, n = have.get(str(race["round"]), {}), race["round"]
        if race.get("is_sprint") and now > _time(race["sprint_start_utc"]) + SESSION_LENGTH["sprint"] and not got.get("S"):
            out.append(f"round {n} sprint result not in yet")
        if now > _time(race["quali_start_utc"]) + SESSION_LENGTH["quali"] and not got.get("Q"):
            out.append(f"round {n} qualifying not in yet")
        if now > _time(race["race_start_utc"]) + SESSION_LENGTH["race"] and not got.get("R"):
            out.append(f"round {n} race result not in yet")
    if finished and current.get("standings_round", 0) < max(finished):
        out.append("official standings not confirmed for the latest race")

    race = current_race(races, finished, now)
    if race:
        n = race["round"]
        if now < freeze_time(race) and f"round_{n:02d}_prequali.json" not in stored:
            out.append(f"round {n} pre-qualifying prediction to make")
        if have.get(str(n), {}).get("Q") and now < _time(race["race_start_utc"]) \
                and f"round_{n:02d}_postquali.json" not in stored:
            out.append(f"round {n} post-qualifying prediction to make")
    return out


def main() -> int:
    season = json.loads(sorted(DATA.glob("season_*.json"))[-1].read_text(encoding="utf-8"))
    path = DATA / "manifest.json"
    manifest = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    store = DATA / "predictions" / str(season["season"])
    stored = {f.name for f in store.glob("*.json")} if store.exists() else set()
    found = reasons(datetime.now(timezone.utc), season, manifest, stored)
    for line in found or ["nothing to do"]:
        print(line, file=sys.stderr)
    print(f"due={'true' if found else 'false'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
