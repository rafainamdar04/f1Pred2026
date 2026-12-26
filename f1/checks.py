"""Rules the data must pass before anything is published.

Each check returns (errors, warnings). Errors stop the job and nothing is
committed; warnings are printed and the job carries on.
"""
from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta

import pandas as pd

from f1 import data

DRIVERS, TEAMS, PER_TEAM = 22, 11, 2
MISSING_QUALI = 3   # drivers per race allowed no qualifying time (no lap set, or excluded)
GRACE = timedelta(days=3)


def _time(value: str | None) -> datetime | None:
    return datetime.fromisoformat(value) if value else None


def season_file(season: dict) -> list[str]:
    errors = []
    drivers = season["drivers"]
    ids = Counter(d["driver_id"] for d in drivers)
    numbers = Counter(d["driver_number"] for d in drivers if d.get("driver_number") is not None)
    teams = Counter(d["constructor_id"] for d in drivers)
    if len(drivers) != DRIVERS:
        errors.append(f"season file lists {len(drivers)} drivers, expected {DRIVERS}")
    errors += [f"driver id {i} appears {n} times" for i, n in ids.items() if n > 1]
    errors += [f"car number {i} appears {n} times" for i, n in numbers.items() if n > 1]
    if len(teams) != TEAMS:
        errors.append(f"season file lists {len(teams)} teams, expected {TEAMS}")
    errors += [f"{t} has {n} drivers, expected {PER_TEAM}" for t, n in teams.items() if n != PER_TEAM]

    races = data.active_races(season)
    rounds = Counter(r["round"] for r in races)
    errors += [f"round {r} appears {n} times" for r, n in rounds.items() if n > 1]
    for a, b in zip(races, races[1:]):
        if _time(a["race_start_utc"]) >= _time(b["race_start_utc"]):
            errors.append(f"round {b['round']} starts before round {a['round']}")
    for r in races:
        sessions = ([r.get("sprint_quali_start_utc"), r.get("sprint_start_utc")] if r["is_sprint"] else []) + \
                   [r.get("quali_start_utc"), r.get("race_start_utc")]
        if any(s is None for s in sessions):
            errors.append(f"round {r['round']} {r['name']} is missing session times")
            continue
        if not r["is_sprint"] and (r.get("sprint_start_utc") or r.get("sprint_quali_start_utc")):
            errors.append(f"round {r['round']} has sprint times but is not a sprint weekend")
        times = [_time(s) for s in sessions]
        if times != sorted(times) or len(set(times)) != len(times):
            errors.append(f"round {r['round']} {r['name']} sessions are out of order")
    return errors


def results(table: pd.DataFrame, season: dict, qualifying: pd.DataFrame, now: datetime) -> tuple[list[str], list[str]]:
    errors, warnings = [], []
    key = ["season", "round", "session", "driver_id"]
    duplicates = table[table.duplicated(key, keep=False)]
    for (y, r, s), _ in duplicates.groupby(["season", "round", "session"]):
        errors.append(f"{y} round {r} {s}: duplicate driver rows")
    for (y, r, s), group in table.groupby(["season", "round", "session"]):
        if sorted(group.finish.tolist()) != list(range(1, len(group) + 1)):
            errors.append(f"{y} round {r} {s}: finishing positions are not 1 to {len(group)}")
    races = table[table.session == "R"]
    for (y, r), group in races.groupby(["season", "round"]):
        missing = int(group.quali_pos.isna().sum())
        if missing > MISSING_QUALI:
            errors.append(f"{y} round {r}: {missing} drivers have no qualifying position")

    year = season["season"]
    current = table[table.season == year]
    grid = {d["driver_id"] for d in season["drivers"]}
    teams = {d["constructor_id"] for d in season["drivers"]}
    entrants = pd.concat([current[["driver_id", "constructor_id"]], qualifying[["driver_id", "constructor_id"]]])
    for team in sorted(set(entrants.constructor_id) - teams):
        errors.append(f"{year}: unknown team '{team}'; add it to CONSTRUCTOR_ALIASES or the season file")
    for driver in sorted(set(entrants.driver_id) - grid):
        team = entrants[entrants.driver_id == driver].constructor_id.iloc[0]
        warnings.append(f"{year}: {driver} drove for {team} as a stand-in")

    done = set(current[current.session == "R"]["round"])
    sprints = set(current[current.session == "S"]["round"])
    for race in data.active_races(season):
        late = now - _time(race["race_start_utc"]) > GRACE
        rnd = race["round"]
        if late and rnd not in done:
            errors.append(f"{year} round {rnd} {race['name']}: no race result 3 days after the race")
        if race["is_sprint"] and rnd in done and rnd not in sprints:
            errors.append(f"{year} round {rnd} {race['name']}: race result but no sprint result")
    return errors, warnings


def standings(table: pd.DataFrame, season: dict, official: tuple[int, dict, dict], now: datetime) -> tuple[list[str], list[str], int]:
    """Compare this season's points with the official standings once they cover our latest race.

    Returns errors, warnings and the round that was confirmed (0 if none yet).
    """
    year = season["season"]
    current = table[table.season == year]
    done = sorted(set(current[current.session == "R"]["round"]))
    if not done:
        return [], [], 0
    latest = done[-1]
    rnd = official[0]
    if rnd == latest:
        return data.official_check(table, year, official), [], latest
    race = next(r for r in data.active_races(season) if r["round"] == latest)
    message = f"official standings are at round {rnd}, our results at round {latest}"
    if now - _time(race["race_start_utc"]) > GRACE:
        return [message + " for over 3 days"], [], 0
    return [], [message + "; checking again next run"], 0
