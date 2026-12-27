"""Season file, results table and Jolpica ingestion.

results.csv has one row per driver per session (R = race, S = sprint) and is the
only source of truth for history, standings and features. manifest.json records
which seasons are complete and checked against the official standings, so they
are never downloaded again.
"""
from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timezone
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
DATA = Path(os.getenv("F1_DATA_DIR", ROOT / "data_ref"))
RESULTS = DATA / "results.csv"
FIRST_SEASON = 2021
API = "https://api.jolpi.ca/ergast/f1"
COLUMNS = ["season", "round", "race_name", "circuit_id", "driver_id", "driver_name", "constructor_id",
           "constructor_name", "grid", "finish", "points", "status", "session", "quali_gap", "quali_pos"]
QUALI_COLUMNS = ["season", "round", "driver_id", "driver_name", "constructor_id", "position", "quali_gap"]
CONSTRUCTOR_ALIASES = {"alphatauri": "rb", "alfa": "audi", "sauber": "audi"}
PACE = 1.0          # seconds between requests: Jolpica allows a short burst of 4 a second and 500 an hour
ATTEMPTS = 8
MATCH_DAYS = 3      # a downloaded race belongs to the calendar race at the same circuit within this many days


class DataError(Exception):
    """Data that must not be published. The job fails and nothing is committed."""


# ── files ──────────────────────────────────────────────────────────────────
def season_file() -> Path:
    return sorted(DATA.glob("season_*.json"))[-1]


def load_season() -> dict:
    """Newest data_ref/season_YYYY.json: the calendar and grid being predicted."""
    return json.loads(season_file().read_text(encoding="utf-8"))


def save_season(season: dict) -> None:
    write_text(DATA / f"season_{season['season']}.json", json.dumps(season, indent=1, ensure_ascii=False) + "\n")


def active_races(season: dict) -> list[dict]:
    """Races still on the calendar, in round order. Cancelled races are kept in the file but skipped."""
    return sorted((r for r in season["races"] if not r.get("cancelled")), key=lambda r: r["round"])


def write_text(path: Path, text: str) -> None:
    """Write via a temporary file, so a crash can never leave half a file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(path.name + ".tmp")
    temp.write_text(text, encoding="utf-8")
    os.replace(temp, path)


def load_results() -> pd.DataFrame:
    return pd.read_csv(RESULTS).reindex(columns=COLUMNS)


def save_results(table: pd.DataFrame) -> None:
    write_text(RESULTS, table[COLUMNS].to_csv(index=False))


def load_qualifying(year: int) -> pd.DataFrame:
    path = DATA / "qualifying.csv"
    if not path.exists():
        return pd.DataFrame(columns=QUALI_COLUMNS)
    return pd.read_csv(path).query("season == @year")


def load_manifest() -> dict:
    path = DATA / "manifest.json"
    manifest = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    return {"seasons": {}, "current": {}, **manifest}


def save_manifest(manifest: dict) -> None:
    write_text(DATA / "manifest.json", json.dumps(manifest, indent=1, sort_keys=True) + "\n")


# ── download ───────────────────────────────────────────────────────────────
_last_request = [0.0]


def _get(url: str) -> dict:
    """GET one Jolpica page. Paced, and retried only for rate limits, server errors and network faults."""
    for attempt in range(ATTEMPTS):
        wait = PACE - (time.monotonic() - _last_request[0])
        if wait > 0:
            time.sleep(wait)
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "f1-race-oracle"})
            with urllib.request.urlopen(request, timeout=30) as response:
                return json.load(response)["MRData"]
        except urllib.error.HTTPError as error:
            if error.code != 429 and error.code < 500:
                raise DataError(f"{url} answered {error.code}") from error
            try:
                delay = float(error.headers.get("Retry-After") or 0)
            except ValueError:
                delay = 0
            delay = delay or 5 * 2 ** attempt
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            delay = 2 * 2 ** attempt
        finally:
            _last_request[0] = time.monotonic()
        time.sleep(min(delay, 120))
    raise DataError(f"{url} still failing after {ATTEMPTS} attempts")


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


def fetch_schedule(season: int, get=_get) -> list[dict]:
    return get(f"{API}/{season}.json?limit=100")["RaceTable"]["Races"]


def fetch_standings(season: int, get=_get) -> tuple[int, dict, dict]:
    """Official points after the latest round: (round, {driver_id: points}, {constructor_id: points})."""
    drivers = get(f"{API}/{season}/driverstandings.json?limit=100")["StandingsTable"]["StandingsLists"]
    teams = get(f"{API}/{season}/constructorstandings.json?limit=100")["StandingsTable"]["StandingsLists"]
    if not drivers:
        return 0, {}, {}
    rnd = int(drivers[0]["round"])
    driver_points = {d["Driver"]["driverId"]: float(d["points"]) for d in drivers[0]["DriverStandings"]}
    team_points = {}
    for t in (teams[0]["ConstructorStandings"] if teams else []):
        cid = CONSTRUCTOR_ALIASES.get(t["Constructor"]["constructorId"], t["Constructor"]["constructorId"])
        team_points[cid] = team_points.get(cid, 0.0) + float(t["points"])
    return rnd, driver_points, team_points


# ── tables ─────────────────────────────────────────────────────────────────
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
    return pd.DataFrame(rows, columns=QUALI_COLUMNS)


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


def driver_ids(season: dict) -> dict[str, str]:
    """Jolpica driver id -> our id. They are equal unless the season file gives a `jolpica_id`."""
    return {d.get("jolpica_id", d["driver_id"]): d["driver_id"] for d in season["drivers"]}


def normalise(frame: pd.DataFrame, season: dict) -> pd.DataFrame:
    """Map Jolpica's driver and team ids onto the current grid's ids and team names."""
    if frame.empty:
        return frame
    frame = frame.copy()
    frame["driver_id"] = frame.driver_id.replace(driver_ids(season))
    frame["constructor_id"] = frame.constructor_id.replace(CONSTRUCTOR_ALIASES)
    names = {d["constructor_id"]: d["constructor_name"] for d in season["drivers"]}
    if "constructor_name" in frame:
        frame["constructor_name"] = frame.constructor_id.map(names).fillna(frame.constructor_name)
    return frame


def calendar_rounds(races: list[dict], season: dict) -> dict[int, int]:
    """Jolpica round -> season-file round, matched by circuit and date, never by number.

    Rounds shift when a race is added or cancelled mid-season (it happened in 2026),
    so matching by number would attach results to the wrong race.
    """
    calendar = active_races(season)
    mapping = {}
    for race in races:
        day = date.fromisoformat(race["date"])
        match = [c for c in calendar if c["circuit_id"] == race["Circuit"]["circuitId"]
                 and abs((date.fromisoformat(c["date"]) - day).days) <= MATCH_DAYS]
        if len(match) != 1:
            raise DataError(f"{race['season']} {race['raceName']} ({race['Circuit']['circuitId']}, {race['date']}) "
                            f"matches {len(match)} races in the season file; the calendar needs updating")
        mapping[int(race["round"])] = match[0]["round"]
    return mapping


def merge(old: pd.DataFrame, new: pd.DataFrame, quali: pd.DataFrame) -> pd.DataFrame:
    """Replace the downloaded seasons and attach qualifying.

    A download may add sessions or correct them (penalties, disqualifications), but
    never remove a session already stored: that means the source is having a bad day.
    """
    out = old
    if not new.empty:
        for year, fresh in new.groupby("season"):
            stored = old[old.season == year]
            had = set(stored[["round", "session"]].itertuples(index=False, name=None))
            got = set(fresh[["round", "session"]].itertuples(index=False, name=None))
            lost = sorted(had - got)
            if lost:
                raise DataError(f"{year}: the download lacks sessions already stored {lost}; keeping the stored data")
        kept = old[~old.season.isin(new.season.unique())]
        out = pd.concat([f for f in (kept, new) if not f.empty], ignore_index=True)
    if not quali.empty and not out.empty:
        indexed = quali.set_index(["season", "round", "driver_id"])
        keys = pd.MultiIndex.from_frame(out[["season", "round", "driver_id"]])
        for column, source in (("quali_gap", "quali_gap"), ("quali_pos", "position")):
            found = indexed[source].reindex(keys).to_numpy()
            out = out.assign(**{column: out[column].where(pd.isna(found) | (out.session != "R"), found)})
    return out.reindex(columns=COLUMNS).sort_values(["season", "round", "session", "finish"]).reset_index(drop=True)


def official_check(table: pd.DataFrame, year: int, standings: tuple[int, dict, dict]) -> list[str]:
    """Differences between our points and the official standings after the same round."""
    rnd, drivers, teams = standings
    ours = table[(table.season == year) & (table["round"] <= rnd)]
    problems = []
    for kind, official, column in (("driver", drivers, "driver_id"), ("team", teams, "constructor_id")):
        mine = ours.groupby(column).points.sum()
        for key in sorted(set(official) | set(mine.index)):
            a, b = official.get(key, 0.0), float(mine.get(key, 0.0))
            if abs(a - b) > 0.01:
                problems.append(f"{year} {kind} {key}: official {a:g}, ours {b:g}")
    return problems


def download_season(year: int, season: dict, get=_get) -> tuple[pd.DataFrame, pd.DataFrame]:
    """One season's races and sprints, plus its qualifying, with our ids."""
    race, sprint, quali = (fetch_races(year, kind, get) for kind in ("results", "sprint", "qualifying"))
    tables = [normalise(results_table(race, "R"), season), normalise(results_table(sprint, "S"), season)]
    qualifying = normalise(quali_table(quali), season)
    if year == season["season"]:  # this season's rounds follow the season file, matched by circuit and date
        mapping = calendar_rounds([*race, *sprint, *quali], season)
        tables = [t.assign(round=t["round"].map(mapping)) for t in tables]
        qualifying = qualifying.assign(round=qualifying["round"].map(mapping))
    parts = [t for t in tables if not t.empty]
    return (pd.concat(parts, ignore_index=True) if parts else tables[0]), qualifying


def ingest(get=_get, now: datetime | None = None) -> pd.DataFrame:
    """Download every season not yet verified, plus the current one, saving after each season.

    A past season is checked against the official final standings and then marked
    verified in manifest.json, so it is never downloaded again. Progress is kept if
    a later season fails, and the next run carries on from there.
    """
    now = now or datetime.now(timezone.utc)
    season = load_season()
    year = season["season"]
    manifest = load_manifest()
    table = load_results() if RESULTS.exists() else pd.DataFrame(columns=COLUMNS)
    todo = [y for y in range(FIRST_SEASON, year)
            if manifest["seasons"].get(str(y), {}).get("status") != "verified"] + [year]
    for y in todo:
        results, quali = download_season(y, season, get)
        table = merge(table, results, quali)
        if y < year:
            if results.empty:
                raise DataError(f"{y}: no results downloaded")
            problems = official_check(table, y, fetch_standings(y, get))
            if problems:
                raise DataError(f"{y} does not match the official standings: " + "; ".join(problems[:5]))
            done = table[table.season == y]
            manifest["seasons"][str(y)] = {
                "status": "verified", "checked_at": now.isoformat(timespec="seconds"),
                "races": int(done[done.session == "R"]["round"].nunique()),
                "sprints": int(done[done.session == "S"]["round"].nunique()), "rows": int(len(done))}
        else:
            write_text(DATA / "qualifying.csv", quali.reindex(columns=QUALI_COLUMNS).to_csv(index=False))
        save_results(table)
        save_manifest(manifest)
        print(f"[ingest] {y}: {len(results)} result rows, {len(quali)} qualifying rows")
    return table
