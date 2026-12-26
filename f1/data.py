"""Season file, results table and Jolpica ingestion.

results.csv has one row per driver per session (R = race, S = sprint) and is the
only source of truth for history, standings and features.
"""
from __future__ import annotations

import json
import os
import time
import unicodedata
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
DATA = Path(os.getenv("F1_DATA_DIR", ROOT / "data_ref"))
RESULTS = DATA / "results.csv"
FIRST_SEASON = 2021
API = "https://api.jolpi.ca/ergast/f1"
COLUMNS = ["season", "round", "race_name", "circuit_id", "driver_id", "driver_name", "constructor_id",
           "constructor_name", "grid", "finish", "points", "status", "session", "quali_gap", "quali_pos"]
CONSTRUCTOR_ALIASES = {"alphatauri": "rb", "alfa": "audi", "sauber": "audi"}


def load_season() -> dict:
    """Newest data_ref/season_YYYY.json: the calendar and grid being predicted."""
    return json.loads(sorted(DATA.glob("season_*.json"))[-1].read_text(encoding="utf-8"))


def load_results() -> pd.DataFrame:
    return pd.read_csv(RESULTS).reindex(columns=COLUMNS)


def _plain(name: str) -> str:
    return unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower().strip()


def _get(url: str) -> dict:
    for attempt in range(4):
        try:
            time.sleep(0.5)  # stay under Jolpica's rate limit
            with urllib.request.urlopen(url, timeout=30) as response:
                return json.load(response)["MRData"]
        except Exception:
            if attempt == 3:
                raise
            time.sleep(2 ** (attempt + 1))
    raise AssertionError("unreachable")


def fetch_races(season: int, kind: str, get=_get) -> list[dict]:
    """All races of one kind (results, sprint, qualifying), following pagination."""
    races: dict[int, dict] = {}
    key = {"results": "Results", "sprint": "SprintResults", "qualifying": "QualifyingResults"}[kind]
    offset, total = 0, 1
    while offset < total:
        page = get(f"{API}/{season}/{kind}.json?limit=100&offset={offset}")
        total, limit = int(page["total"]), int(page["limit"])
        for race in page["RaceTable"]["Races"]:
            entry = races.setdefault(int(race["round"]), {**race, key: []})
            entry[key].extend(race.get(key, []))
        offset += limit
    return [races[r] for r in sorted(races)]


def _seconds(lap: str | None) -> float | None:
    if not lap:
        return None
    minutes, _, seconds = lap.rpartition(":")
    return int(minutes or 0) * 60 + float(seconds)


def quali_table(races: list[dict]) -> pd.DataFrame:
    """One row per driver per qualifying session, with the gap to the fastest time."""
    rows = []
    for race in races:
        entries = []
        for item in race["QualifyingResults"]:
            last = item.get("Q3") or item.get("Q2") or item.get("Q1")
            entries.append({
                "season": int(race["season"]), "round": int(race["round"]),
                "driver_id": item["Driver"]["driverId"],
                "driver_name": f'{item["Driver"]["givenName"]} {item["Driver"]["familyName"]}',
                "constructor_id": item["Constructor"]["constructorId"],
                "position": int(item["position"]), "lap": _seconds(last),
            })
        best = min((e["lap"] for e in entries if e["lap"]), default=None)
        for e in entries:
            lap = e.pop("lap")
            e["quali_gap"] = round(lap - best, 3) if lap and best else None
        rows += entries
    return pd.DataFrame(rows)


def normalise(frame: pd.DataFrame, season: dict) -> pd.DataFrame:
    """Map ids onto the current grid's ids and team names."""
    if frame.empty:
        return frame
    frame = frame.copy()
    ids = {_plain(d["driver_name"]): d["driver_id"] for d in season["drivers"]}
    frame["driver_id"] = [ids.get(_plain(n), i) for n, i in zip(frame.driver_name, frame.driver_id)]
    frame["constructor_id"] = frame.constructor_id.replace(CONSTRUCTOR_ALIASES)
    names = {d["constructor_id"]: d["constructor_name"] for d in season["drivers"]}
    if "constructor_name" in frame:
        frame["constructor_name"] = frame.constructor_id.map(names).fillna(frame.constructor_name)
    return frame


def results_table(races: list[dict], session: str) -> pd.DataFrame:
    key = "Results" if session == "R" else "SprintResults"
    rows = []
    for race in races:
        for item in race[key]:
            grid = int(item.get("grid", 0))
            rows.append({
                "season": int(race["season"]), "round": int(race["round"]), "race_name": race["raceName"],
                "circuit_id": race["Circuit"]["circuitId"], "driver_id": item["Driver"]["driverId"],
                "driver_name": f'{item["Driver"]["givenName"]} {item["Driver"]["familyName"]}',
                "constructor_id": item["Constructor"]["constructorId"],
                "constructor_name": item["Constructor"]["name"], "grid": grid or None,
                "finish": int(item["position"]), "points": float(item["points"]),
                "status": item.get("status", ""), "session": session, "quali_gap": None, "quali_pos": None,
            })
    return pd.DataFrame(rows, columns=COLUMNS)


def merge(old: pd.DataFrame, new: pd.DataFrame, quali: pd.DataFrame) -> pd.DataFrame:
    """Replace every season present in `new` (the download covers whole seasons), then attach qualifying."""
    out = old
    if not new.empty:
        out = pd.concat([old[~old.season.isin(new.season.unique())], new], ignore_index=True)
    if not quali.empty:
        indexed = quali.set_index(["season", "round", "driver_id"])
        keys = pd.MultiIndex.from_frame(out[["season", "round", "driver_id"]])
        for column, source in (("quali_gap", "quali_gap"), ("quali_pos", "position")):
            found = indexed[source].reindex(keys).to_numpy()
            out = out.assign(**{column: out[column].where(pd.isna(found) | (out.session != "R"), found)})
    return out[COLUMNS].sort_values(["season", "round", "session", "finish"]).reset_index(drop=True)


def ingest(seasons: list[int] | None = None) -> pd.DataFrame:
    """Download results and qualifying and fold them into results.csv.

    With no argument: every season on the first run (until data_ref/.backfilled
    exists), afterwards only the current and previous one.
    """
    season = load_season()
    marker = DATA / ".backfilled"
    if seasons is None:
        first = season["season"] - 1 if marker.exists() else FIRST_SEASON
        seasons = list(range(first, season["season"] + 1))
    table = load_results()
    qualis = []
    for year in seasons:
        race = normalise(results_table(fetch_races(year, "results"), "R"), season)
        sprint = normalise(results_table(fetch_races(year, "sprint"), "S"), season)
        quali = normalise(quali_table(fetch_races(year, "qualifying")), season)
        parts = [f for f in (race, sprint) if not f.empty]
        table = merge(table, pd.concat(parts) if parts else race, quali)
        if not quali.empty:
            qualis.append(quali)
        print(f"[ingest] {year}: {len(race)} race rows, {len(sprint)} sprint rows, {len(quali)} qualifying rows")
    table.to_csv(RESULTS, index=False)
    if qualis:
        pd.concat(qualis).query("season == @season['season']").to_csv(DATA / "qualifying.csv", index=False)
    if seasons[0] == FIRST_SEASON:
        marker.write_text("full history downloaded\n")
    return table


def load_qualifying(year: int) -> pd.DataFrame:
    path = DATA / "qualifying.csv"
    if not path.exists():
        return pd.DataFrame(columns=["season", "round", "driver_id", "position", "quali_gap"])
    return pd.read_csv(path).query("season == @year")
