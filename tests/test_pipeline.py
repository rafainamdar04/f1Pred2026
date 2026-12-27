import itertools
import json
import shutil
from datetime import datetime, timedelta, timezone

import numpy as np
import pandas as pd
import pytest

from f1 import __main__ as cli
from f1 import backtest, checks, data, due, eda, model, podium, publish, schedule, title

PRESEASON = datetime(2026, 12, 26, tzinfo=timezone.utc)


@pytest.fixture(autouse=True)
def fewer_title_models(monkeypatch, request):
    """Two model versions keep the site tests quick. Tests marked `all_seeds` use the real number."""
    if "all_seeds" not in request.keywords:
        monkeypatch.setattr(title, "SEEDS", range(1, 3))


@pytest.fixture
def sandbox(tmp_path, monkeypatch):
    """A copy of the data folder without any stored predictions or downloads."""
    folder = tmp_path / "data"
    folder.mkdir()
    shutil.copy(data.ROOT / "data_ref" / "season_2027.json", folder / "season_2027.json")
    history = pd.read_csv(data.ROOT / "data_ref" / "results.csv")
    history[history.season < 2027].to_csv(folder / "results.csv", index=False)  # tests start pre-season
    monkeypatch.setattr(data, "DATA", folder)
    monkeypatch.setattr(data, "RESULTS", folder / "results.csv")
    return folder


def read(folder, name):
    return json.loads((folder / f"{name}.json").read_text(encoding="utf-8"))


def features_for(results, season, rnd):
    results = results[results.season >= season - 1]
    frame = model.add_expected_quali(model.build_features(results))
    rows = frame[(frame.season == season) & (frame["round"] == rnd)]
    return rows.set_index("driver_id")[sorted({*model.BASE_FEATURES, *model.Q_FEATURES, "expected_quali"})].sort_index()


def test_a_race_never_sees_its_own_or_later_results():
    results = data.load_results()
    before = features_for(results, 2024, 10)
    changed = results.copy()
    later = (changed.season > 2024) | ((changed.season == 2024) & (changed["round"] >= 10))
    changed.loc[later, "finish"] = 1
    changed.loc[later, "points"] = 99
    changed.loc[later, "quali_gap"] = 9.0
    changed.loc[later, "grid"] = 1
    changed.loc[later, "quali_pos"] = 1
    pd.testing.assert_frame_equal(before, features_for(changed, 2024, 10))


def test_a_podium_prediction_never_uses_its_own_or_later_results():
    results = data.load_results()
    results = results[results.season >= 2024]

    def chances(table):
        frame = model.build_features(table)
        frame["quali_surprise"] = 0.0  # its own leakage test is above
        race = frame[(frame.season == 2026) & (frame["round"] == 10)]
        return podium.predict(podium.fit(model.before(frame, 2026, 10)), race).set_index("driver_id")[list(podium.PLACES)].sort_index()
    changed = results.copy()
    later = (changed.season == 2026) & (changed["round"] >= 10)
    changed.loc[later, "finish"] = changed[later].groupby(["round", "session"]).finish.rank(ascending=False)
    changed.loc[later, "points"] = 99
    pd.testing.assert_frame_equal(chances(results), chances(changed))


def test_podium_model_and_baseline_use_qualifying_order_not_the_official_grid():
    results = data.load_results()
    results = results[(results.season == 2026) & (results.session == "R") & (results["round"] <= 3)].copy()
    before = model.build_features(results)
    known = before.quali_pos.notna()
    assert (before.quali_position[known] == before.quali_pos[known]).all()
    assert (~known).any() and (before.quali_position[~known] == before.grid[~known]).all()  # fallback
    penalties = results.copy()
    penalties.loc[penalties.quali_pos.notna(), "grid"] = 22
    after = model.build_features(penalties)
    assert "grid" not in podium.INPUTS and podium.BASELINE_INPUTS == ("quali_position",)
    columns = sorted(set(podium.INPUTS) - {"quali_surprise"})
    pd.testing.assert_frame_equal(before[columns], after[columns])


def test_ties_are_not_broken_by_the_result():
    results = data.load_results()
    results = results[(results.season == 2026) & (results["round"] <= 3)]
    frame = model.build_features(results)
    shuffled = model.build_features(results.sample(frac=1, random_state=1))
    columns = ["season", "round", "driver_id", *model.BASE_FEATURES]
    pd.testing.assert_frame_equal(frame[columns], shuffled[columns])
    tied = frame[frame["round"] == 3].assign(quali_position=5.0)
    simple = podium.fit(frame[frame["round"] < 3], podium.BASELINE_INPUTS)
    assert podium.predict(simple, tied).driver_id.tolist() == sorted(tied.driver_id)


def test_preseason_site(sandbox, tmp_path):
    out = tmp_path / "api"
    publish.Site(PRESEASON, out, tmp_path / "pred").build({"model": 1})
    calendar = read(out, "calendar")
    assert calendar["season"] == 2027 and len(calendar["races"]) == 24
    assert sum(r["is_sprint"] for r in calendar["races"]) == 10
    assert calendar["next_round"] == 1
    first = calendar["races"][0]
    assert first["qualifying_predicted"] and not (first["qualified"] or first["podium_predicted"] or first["finished"])
    assert not any(r["qualifying_predicted"] for r in calendar["races"][1:])
    # only what the three pages read, for this season only
    assert {f.relative_to(out).as_posix() for f in out.rglob("*.json")} == {
        "calendar.json", "standings.json", "status.json", "podium-score.json", "podium-check.json", "title-forecast.json",
        "title-history.json", "predictions/1/qualifying.json"}  # no podium prediction before qualifying
    drivers = read(out, "standings")["drivers"]
    assert len(drivers) == 22 and all(d["points"] == 0 for d in drivers)
    assert read(out, "status")["rounds_completed"] == 0
    score = read(out, "podium-score")
    assert score["message"] == "Starts at Bahrain" and score["races"] == 0 and score["average"] is None
    assert read(out, "podium-check") == {"model": 1}
    qualifying = read(out, "predictions/1/qualifying")
    assert len(qualifying["rows"]) == 22 and qualifying["actual"] is None
    forecast = read(out, "title-forecast")
    assert forecast["races_remaining"] == 24
    for board in ("drivers", "constructors"):
        assert sum(r["chance"] for r in forecast[board]) == pytest.approx(1, abs=0.01)
    history = read(out, "title-history")["rounds"]
    assert [r["round"] for r in history] == [0]
    assert history[0]["drivers"] == {r["driver_id"]: r["chance"] for r in forecast["drivers"]}
    # a later run with no new data changes nothing, so the update job has nothing to commit
    stamp = read(out, "status")["last_pipeline_run"]
    publish.Site(PRESEASON + timedelta(days=1), out, tmp_path / "pred").build()
    assert read(out, "status")["last_pipeline_run"] == stamp and read(out, "podium-check") == {"model": 1}


def test_predictions_freeze_and_live_scoring(sandbox, tmp_path):
    out, store = tmp_path / "api", tmp_path / "pred"
    publish.Site(PRESEASON, out, store).build()
    first_quali = read(out, "predictions/1/qualifying")
    season = data.load_season()
    race = season["races"][0]
    quali = datetime.fromisoformat(race["quali_start_utc"])
    pd.DataFrame([{"season": 2027, "round": 1, "driver_id": d["driver_id"], "driver_name": d["driver_name"],
                   "constructor_id": d["constructor_id"], "position": i, "quali_gap": i / 10}
                  for i, d in enumerate(season["drivers"], 1)]).to_csv(sandbox / "qualifying.csv", index=False)

    publish.Site(quali + timedelta(hours=2), out, store).build()
    prediction = read(out, "predictions/1/podium")
    assert prediction["actual"] is None
    for table in (prediction["rows"], [row["baseline"] for row in prediction["rows"]]):
        for place in podium.PLACES:
            assert sum(row[place] for row in table) == pytest.approx(1, abs=1e-4)
    assert prediction["model_podium"] == [row["driver_id"] for row in prediction["rows"][:3]]
    assert prediction["baseline_podium"] == [d["driver_id"] for d in season["drivers"][:3]]  # the top three qualifiers
    checked = read(out, "predictions/1/qualifying")
    assert checked["rows"] == first_quali["rows"]
    assert len(checked["actual"]["rows"]) == 22 and checked["actual"]["mae"] >= 0

    rows = pd.DataFrame([{"season": 2027, "round": 1, "race_name": race["name"], "circuit_id": race["circuit_id"],
                          "driver_id": d["driver_id"], "driver_name": d["driver_name"],
                          "constructor_id": d["constructor_id"], "constructor_name": d["constructor_name"],
                          "grid": i, "finish": i, "points": 25 if i == 1 else 0, "status": "Finished",
                          "session": "R", "quali_gap": None} for i, d in enumerate(season["drivers"], 1)])
    pd.concat([data.load_results(), rows]).to_csv(sandbox / "results.csv", index=False)
    publish.Site(quali + timedelta(days=3), out, store).build()
    score = read(out, "podium-score")
    assert score["message"] == "After 1 race" and score["missed"] == []
    assert score["average"]["qualifying"]["drivers"] == score["average"]["qualifying"]["exact"] == 3  # everyone finished where they qualified
    chances = [row["baseline"][place] for row, place in zip(sorted(prediction["rows"], key=lambda x: x["quali_position"]), podium.PLACES)]
    assert score["average"]["qualifying"]["log_loss"] == pytest.approx(-np.mean(np.log(chances)), abs=1e-3)
    assert read(out, "status")["rounds_completed"] == 1
    page = read(out, "predictions/1/podium")
    assert {k: v for k, v in page.items() if k != "actual"} == {k: v for k, v in prediction.items() if k != "actual"}
    assert [r["driver_id"] for r in page["actual"]["podium"]] == prediction["baseline_podium"]
    assert page["actual"]["finish"][season["drivers"][4]["driver_id"]] == 5
    expected = "level" if page["model_podium"] == page["baseline_podium"] else "qualifying"
    assert page["actual"]["closer"] == expected and score["closer"][expected] == 1
    assert "not beating qualifying" in score["answer"]  # the baseline was perfect, so the model cannot be ahead
    assert read(out, "standings")["drivers"][0]["points"] == 25
    assert read(out, "predictions/2/qualifying")["round"] == 2  # the loop restarts for the next race
    assert read(out, "title-forecast")["races_remaining"] == 23


def test_no_prediction_is_created_after_the_fact(sandbox, tmp_path):
    out = tmp_path / "api"
    after_quali = datetime.fromisoformat(data.load_season()["races"][0]["quali_start_utc"]) + timedelta(hours=1)
    publish.Site(after_quali, out, tmp_path / "pred").build()
    assert not (out / "predictions").exists() and not list((tmp_path / "pred").rglob("round_01_*"))


def test_stale_results_are_reported(sandbox, tmp_path):
    site = publish.Site(datetime(2027, 4, 1, tzinfo=timezone.utc), tmp_path / "api", tmp_path / "pred")
    assert site.stale_rounds() == [1, 2]


def test_ingest_follows_pages_and_maps_new_drivers():
    def entry(position, driver, given, family):
        return {"position": str(position), "grid": str(position), "points": "0", "status": "Finished",
                "Driver": {"driverId": driver, "givenName": given, "familyName": family},
                "Constructor": {"constructorId": "haas", "name": "Haas F1 Team"}}
    pages = [entry(1, "bearman", "Oliver", "Bearman"), entry(2, "rafael_camara", "Rafael", "Camara")]

    def fake(url):
        offset = int(url.split("offset=")[1])
        race = {"season": "2027", "round": "1", "raceName": "Bahrain Grand Prix",
                "Circuit": {"circuitId": "bahrain"}, "Results": [pages[offset]]}
        return {"total": "2", "limit": "1", "RaceTable": {"Races": [race]}}

    races = data.fetch_races(2027, "results", get=fake)
    table = data.normalise(data.results_table(races, "R"), data.load_season())
    assert table.driver_id.tolist() == ["bearman", "camara"]


def _fake_season(season, kind, get=None):
    if season == 2027:
        return []
    base = {"season": str(season), "round": "1", "raceName": "Bahrain Grand Prix", "date": f"{season}-03-10",
            "Circuit": {"circuitId": "bahrain"}}
    driver = {"Driver": {"driverId": "russell", "givenName": "George", "familyName": "Russell"},
              "Constructor": {"constructorId": "mercedes", "name": "Mercedes"}}
    result = {**driver, "position": "1", "grid": "1", "points": "25", "status": "Finished"}
    key, item = {"results": ("Results", result), "sprint": ("SprintResults", {**result, "points": "8"}),
                 "qualifying": ("QualifyingResults", {**driver, "position": "1", "Q1": "1:30.000"})}[kind]
    return [{**base, key: [item]}]


def test_download_verifies_each_past_season_once(sandbox, monkeypatch):
    (sandbox / "results.csv").unlink()  # first download, nothing stored yet
    calls = []
    monkeypatch.setattr(data, "fetch_races", lambda s, k, get=None: calls.append(s) or _fake_season(s, k))
    monkeypatch.setattr(data, "fetch_standings", lambda s, get=None: (1, {"russell": 33.0}, {"mercedes": 33.0}))
    table = data.ingest()
    assert sorted(table.season.unique()) == [2021, 2022, 2023, 2024, 2025, 2026]
    assert len(table) == 12 and (table[table.session == "R"].quali_gap == 0).all()
    manifest = data.load_manifest()
    assert all(manifest["seasons"][str(y)]["status"] == "verified" for y in range(2021, 2027))
    assert data.load_qualifying(2027).empty
    calls.clear()
    data.ingest()  # verified seasons are not downloaded again
    assert set(calls) == {2027}


def test_a_season_that_disagrees_with_the_official_standings_is_not_verified(sandbox, monkeypatch):
    (sandbox / "results.csv").unlink()
    monkeypatch.setattr(data, "fetch_races", lambda s, k, get=None: _fake_season(s, k))
    monkeypatch.setattr(data, "fetch_standings", lambda s, get=None: (1, {"russell": 25.0}, {"mercedes": 25.0}))
    with pytest.raises(data.DataError, match="official standings"):
        data.ingest()
    assert "2021" not in data.load_manifest()["seasons"]


def test_a_download_never_removes_stored_sessions():
    row = {c: None for c in data.COLUMNS}
    old = pd.DataFrame([{**row, "season": 2026, "round": r, "session": "R", "driver_id": "x", "finish": 1}
                        for r in (1, 2)])
    with pytest.raises(data.DataError, match="lacks sessions"):
        data.merge(old, old[old["round"] == 1], pd.DataFrame())
    corrected = old.assign(finish=1, points=10.0)  # corrections to existing sessions are fine
    assert data.merge(old, corrected, pd.DataFrame()).points.tolist() == [10.0, 10.0]


def test_results_are_matched_to_races_by_circuit_not_round_number():
    season = data.load_season()
    shifted = {"season": "2027", "round": "9", "raceName": "Japanese Grand Prix", "date": "2027-04-11",
               "Circuit": {"circuitId": "suzuka"}}
    assert data.calendar_rounds([shifted], season) == {9: 4}
    unknown = {**shifted, "Circuit": {"circuitId": "sepang"}}
    with pytest.raises(data.DataError, match="calendar needs updating"):
        data.calendar_rounds([unknown], season)


def test_season_file_rules():
    season = data.load_season()
    assert checks.season_file(season) == []
    broken = json.loads(json.dumps(season))
    broken["drivers"][0]["constructor_id"] = broken["drivers"][2]["constructor_id"]
    broken["races"][0]["sprint_quali_start_utc"] = None
    errors = " ".join(checks.season_file(broken))
    assert "3 drivers" in errors and "1 drivers" in errors and "missing session times" in errors


def test_results_rules_accept_stand_ins_but_not_unknown_teams():
    season = data.load_season()
    row = {"season": 2027, "round": 1, "session": "R", "grid": 1, "quali_pos": 1}
    table = pd.DataFrame([{**row, "driver_id": d["driver_id"], "constructor_id": d["constructor_id"], "finish": i}
                          for i, d in enumerate(season["drivers"], 1)])
    table.loc[0, "driver_id"] = "ocon"
    now = datetime(2027, 3, 14, 18, tzinfo=timezone.utc)
    errors, warnings = checks.results(table, season, pd.DataFrame(columns=["driver_id", "constructor_id"]), now)
    assert warnings == [f"2027: ocon drove for {season['drivers'][0]['constructor_id']} as a stand-in"]
    assert any("no sprint result" in e for e in errors)  # round 1 is a sprint weekend
    table.loc[1, "constructor_id"] = "andretti"
    errors, _ = checks.results(table, season, pd.DataFrame(columns=["driver_id", "constructor_id"]), now)
    assert any("unknown team 'andretti'" in e for e in errors)


def test_official_standings_may_lag_for_three_days():
    season = data.load_season()
    table = pd.DataFrame([{"season": 2027, "round": 1, "session": "R", "driver_id": "russell",
                           "constructor_id": "mercedes", "points": 25.0}])
    race = datetime.fromisoformat(season["races"][0]["race_start_utc"])
    lagging = (0, {}, {})
    assert checks.standings(table, season, lagging, race + timedelta(hours=5))[:2] == ([], [
        "official standings are at round 0, our results at round 1; checking again next run"])
    assert checks.standings(table, season, lagging, race + timedelta(days=4))[0]
    errors, _, confirmed = checks.standings(table, season, (1, {"russell": 18.0}, {"mercedes": 25.0}), race)
    assert confirmed == 1 and errors == ["2027 driver russell: official 18, ours 25"]


def test_calendar_sync_renumbers_and_cancels(sandbox, tmp_path):
    season = data.load_season()
    store = tmp_path / "pred"
    store.mkdir()
    (store / "round_02_prequali.json").write_text(json.dumps({"round": 2, "rows": [{"round": 2}]}))
    (store / "round_08_prequali.json").write_text(json.dumps({"round": 8, "rows": []}))
    schedule_rows, n = [], 0
    for race in season["races"]:
        if race["circuit_id"] == "monaco":
            continue  # cancelled
        n += 1
        if n == 2:  # a new race slots in as round 2
            schedule_rows.append({"round": "2", "raceName": "Malaysian Grand Prix", "date": "2027-03-17",
                                  "time": "08:00:00Z", "Circuit": {"circuitId": "sepang"},
                                  "Qualifying": {"date": "2027-03-16", "time": "08:00:00Z"}})
            n += 1
        schedule_rows.append({"round": str(n), "raceName": race["name"], "date": race["race_start_utc"][:10],
                              "time": race["race_start_utc"][11:19] + "Z", "Circuit": {"circuitId": race["circuit_id"]},
                              **({"Sprint": {"date": race["sprint_start_utc"][:10], "time": race["sprint_start_utc"][11:19] + "Z"}}
                                 if race["is_sprint"] else {})})
    notes = schedule.sync(get=lambda url: {"RaceTable": {"Races": schedule_rows}}, store=store)
    synced = data.load_season()
    rounds = {r["circuit_id"]: r["round"] for r in data.active_races(synced)}
    assert rounds["jeddah"] == 3 and rounds["sepang"] == 2 and "monaco" not in rounds
    assert sorted(rounds.values()) == list(range(1, 25))
    assert any(r.get("cancelled") and r["circuit_id"] == "monaco" for r in synced["races"])
    moved = json.loads((store / "round_03_prequali.json").read_text())
    assert moved["round"] == 3 and moved["rows"][0]["round"] == 3
    assert not (store / "round_02_prequali.json").exists() and (store / "cancelled" / "round_08_prequali.json").exists()
    assert any("cancelled: Monaco" in note for note in notes)
    assert checks.season_file(synced) == []


def test_hourly_check_knows_when_there_is_work():
    season = data.load_season()
    assert due.FIRST_SEASON == data.FIRST_SEASON and due.CALENDAR_EVERY == schedule.CHECK_EVERY
    verified = {"seasons": {str(y): {"status": "verified"} for y in range(2021, 2027)},
                "calendar_checked_at": "2026-12-26T00:00:00+00:00", "current": {"season": 2027, "rounds": {}}}
    stored = {"round_01_qualifying.json"}
    assert due.reasons(PRESEASON, season, verified, stored) == []
    assert due.reasons(PRESEASON, season, verified, set()) == ["round 1 qualifying prediction to make"]
    assert "2021 is not downloaded and verified yet" in due.reasons(PRESEASON, season, {}, stored)
    race = datetime.fromisoformat(season["races"][0]["race_start_utc"])
    late = due.reasons(race + timedelta(hours=3), season, verified, stored)
    assert "round 1 race result not in yet" in late and "round 1 sprint result not in yet" in late


def test_sprint_weekend_timeline(sandbox, tmp_path):
    """Bahrain is a sprint weekend: freeze at sprint qualifying, stay on the race until its result is in."""
    out, store = tmp_path / "api", tmp_path / "pred"
    season = data.load_season()
    race = season["races"][0]
    sprint_quali = datetime.fromisoformat(race["sprint_quali_start_utc"])
    start = datetime.fromisoformat(race["race_start_utc"])
    publish.Site(sprint_quali + timedelta(hours=1), out, store).build()
    assert not (store / "2027" / "round_01_qualifying.json").exists()  # too late: sprint qualifying has begun

    pd.DataFrame([{"season": 2027, "round": 1, "driver_id": d["driver_id"], "driver_name": d["driver_name"],
                   "constructor_id": d["constructor_id"], "position": i, "quali_gap": i / 10}
                  for i, d in enumerate(season["drivers"], 1)]).to_csv(sandbox / "qualifying.csv", index=False)
    publish.Site(start + timedelta(minutes=30), out, store).build()  # race running, no result yet
    assert read(out, "status")["rounds_completed"] == 0
    assert not list((store / "2027").glob("round_02_*"))  # no prediction for round 2 without round 1's result
    assert read(out, "calendar")["races"][0]["finished"] is False and read(out, "calendar")["next_round"] == 1

    rows = pd.DataFrame([{"season": 2027, "round": 1, "race_name": race["name"], "circuit_id": race["circuit_id"],
                          "driver_id": d["driver_id"], "driver_name": d["driver_name"],
                          "constructor_id": d["constructor_id"], "constructor_name": d["constructor_name"],
                          "grid": i, "finish": i, "points": 25 if i == 1 else 0, "status": "Finished",
                          "session": s, "quali_gap": None} for s in ("S", "R") for i, d in enumerate(season["drivers"], 1)])
    pd.concat([data.load_results(), rows]).to_csv(sandbox / "results.csv", index=False)
    publish.Site(start + timedelta(hours=3), out, store).build()  # result in, same evening
    assert read(out, "calendar")["races"][0]["finished"] and read(out, "calendar")["next_round"] == 2
    late = read(out, "predictions/1/qualifying")
    assert late["rows"] == [] and len(late["actual"]["rows"]) == 22  # the real order is shown without a prediction
    unpredicted = read(out, "predictions/1/podium")
    assert unpredicted["rows"] == [] and len(unpredicted["actual"]["podium"]) == 3 and "closer" not in unpredicted["actual"]
    score = read(out, "podium-score")
    assert score["races"] == 0 and score["missed"] == [1]  # qualifying arrived after the start: nothing is made up
    assert read(out, "standings")["drivers"][0]["points"] == 50  # race plus sprint


def test_title_simulation_respects_points_already_won():
    decided = title.simulate(np.array([100.0, 0, 0, 0]), np.zeros(4), np.array(["a", "a", "b", "b"]), [True], n=500)
    assert decided["drivers"]["chance"].tolist() == [1, 0, 0, 0]
    open_race = title.simulate(np.zeros(4), np.array([1.5, 0, 0, -1.5]), np.array(["a", "b", "b", "a"]), [False] * 5, n=4000)
    chance = open_race["drivers"]["chance"]
    assert chance[0] > chance[1] > chance[3]
    # one Grand Prix plus one sprint hands out a fixed number of points
    total = title.simulate(np.zeros(12), np.zeros(12), np.array(["a", "b"] * 6), [True], n=50)
    assert total["drivers"]["expected"].sum() == pytest.approx(101 + 36)


@pytest.mark.all_seeds
def test_title_forecast_does_not_depend_on_row_order(sandbox, tmp_path):
    assert len(title.SEEDS) == 20
    site = publish.Site(PRESEASON, tmp_path / "api", tmp_path / "pred")
    drivers, constructors = site.standings()
    forecast = site.title_forecast(drivers, constructors)
    # same data in another order: results file, driver list and constructor list
    last = site.results[site.results.session == "R"].iloc[[-1]]
    mixed = site.results.drop(last.index).sample(frac=1, random_state=3)
    site.results = pd.concat([mixed, last])  # the last row only names the latest race
    assert site.title_forecast(drivers[::-1], constructors[::-1]) == forecast


def test_no_favourite_is_named_when_the_top_two_are_close():
    assert title.verdict({"a": 0.39, "b": 0.31, "c": 0.3}) == {"too_close": True, "leaders": ["a", "b"]}
    assert title.verdict({"a": 0.30, "b": 0.40}) == {"too_close": True, "leaders": ["b", "a"]}  # exactly 10 points
    assert title.verdict({"a": 0.4001, "b": 0.30}) == {"too_close": False, "leaders": ["a"]}


def test_place_chances_match_every_possible_podium():
    strengths = np.array([1.2, 0.4, 0.4, -0.3, -2.0])
    weight = np.exp(strengths)
    expected = np.zeros((5, 3))
    for trio in itertools.permutations(range(5), 3):
        p, left = 1.0, weight.sum()
        for driver in trio:
            p, left = p * weight[driver] / left, left - weight[driver]
        for place, driver in enumerate(trio):
            expected[driver, place] += p
    assert np.allclose(podium.place_chances(strengths), expected)
    lopsided = podium.place_chances(np.array([40.0, 0, 0, -1] + [-3.0] * 18))
    assert np.allclose(lopsided.sum(axis=0), 1) and (lopsided >= 0).all()


def test_podium_model_learns_and_handles_new_drivers_and_teams():
    results = data.load_results()
    frame = model.build_features(results[results.season >= 2025])
    frame["quali_surprise"] = np.nan  # an input without any data must not break the fit
    past = model.before(frame, 2026, 12)
    fitted = podium.fit(past)
    weights = dict(zip(fitted.inputs, fitted.weights))
    assert weights["quali_position"] < 0 < weights["driver_points_form"]  # qualifying further back hurts, form helps
    assert fitted.races == past[["season", "round"]].drop_duplicates().shape[0]
    # new drivers in a new team, with no qualifying time either
    field = frame[(frame.season == 2026) & (frame["round"] == 12)].copy()
    new = field.index[-2:]
    field.loc[new, "driver_id"] = ["new_driver_1", "new_driver_2"]
    field.loc[new, "constructor_id"] = "new_team"
    field.loc[new, ["driver_points_form", "team_points_form", "quali_gap"]] = np.nan
    ranked = podium.predict(fitted, field)
    chances = ranked[list(podium.PLACES)].to_numpy()
    assert len(ranked) == len(field) and np.isfinite(chances).all() and (chances > 0).all()
    assert np.allclose(chances.sum(axis=0), 1)


def test_podium_scoring():
    chances = {d: {"first": p, "second": p, "third": p} for d, p in (("a", 0.5), ("b", 0.25), ("c", 0.25))}
    s = podium.score(["a", "c", "x"], chances, ["a", "b", "c"])
    assert (s["drivers"], s["exact"]) == (2, 1)
    assert s["log_loss"] == pytest.approx(-(np.log(0.5) + 2 * np.log(0.25)) / 3)
    assert np.isfinite(podium.score(["a", "b", "c"], chances, ["a", "b", "stand_in"])["log_loss"])


def test_the_answer_follows_the_numbers():
    def part(seasons, drivers, loss):
        x = lambda low, high: {"value": (low + high) / 2, "low": low, "high": high}
        side = {"drivers": {"value": 2.0}, "log_loss": {"value": 1.6}, "typical_chance": 0.2}
        return {"seasons": seasons, "races": 9, "model": side, "small": side, "baseline": side, "difference": {"drivers": x(*drivers), "log_loss": x(*loss)}}

    def say(drivers, loss, late=(-0.1, -0.05), inputs=(0.1, -0.1)):
        without = [{"label": name, "log_loss": {"low": low}} for name, low in zip(("Driver form", "Team form"), inputs)]
        return backtest.answer({**part([2022, 2026], drivers, loss), "without": without, "small_inputs": ["Qualifying position", "Driver form"],
                                "periods": [part([2022, 2024], drivers, (-0.4, -0.2)), part([2025, 2026], drivers, late)]})
    better, unclear, worse = (-0.3, -0.1), (-0.1, 0.1), (0.1, 0.3)
    assert say((0.1, 0.3), better)["sentence"].startswith("Yes: ") and "names more" in say((0.1, 0.3), better)["sentence"]
    partly = say((-0.1, 0.3), better)
    assert partly["sentence"].startswith("Partly: ") and ", but it does not clearly name more" in partly["sentence"]
    assert "could be luck" in partly["points"][1] and "smaller in 2025-2026" in partly["points"][2]
    assert "larger in 2025-2026" in say((-0.1, 0.3), better, late=(-0.9, -0.5))["points"][2]
    assert "it is not clear" in say((-0.1, 0.3), better, late=(-0.1, 0.05))["points"][2]
    assert "neither is clear" in partly["points"][2] and "Smaller model" in partly["points"][4]
    assert partly["points"][3] == "Inputs: team form adds nothing measurable once the other inputs are known."
    assert say((-0.1, 0.3), unclear)["sentence"].startswith("Not clearly: ")
    assert say((-0.3, -0.1), better)["sentence"].startswith("No: ") and say((0.1, 0.3), worse)["sentence"].startswith("No: ")


def test_which_podium_was_closer():
    s = lambda drivers, exact: {"drivers": drivers, "exact": exact}
    assert backtest.closer(s(2, 0), s(1, 1)) == "model" and backtest.closer(s(2, 0), s(2, 1)) == "qualifying"
    assert backtest.closer(s(1, 1), s(1, 1)) == "level"


def test_documents_only_change_between_the_marks(tmp_path, monkeypatch):
    monkeypatch.setattr(data, "ROOT", tmp_path)
    (tmp_path / "x.md").write_text("By hand 1\n<!-- a:start -->\nold\n<!-- a:end -->\nBy hand 2\n", encoding="utf-8")
    cli.fill("x.md", {"a": ["new"], "missing": ["never shown"]})
    assert (tmp_path / "x.md").read_text(encoding="utf-8") == "By hand 1\n<!-- a:start -->\nnew\n<!-- a:end -->\nBy hand 2\n"
    cli.fill("absent.md", {"a": ["new"]})
    assert not (tmp_path / "absent.md").exists()


def test_background_check_reports_averages_only(monkeypatch):
    results = data.load_results()
    results = results[(results.season == 2024) | ((results.season >= 2025) & (results["round"] <= results.season - 2022))]  # 3 races of 2025, 4 of 2026
    frame = model.build_features(results)
    frame["quali_surprise"] = 0.0
    monkeypatch.setattr(backtest, "SEASONS", range(2025, 2027))
    monkeypatch.setattr(backtest, "PERIODS", ((2025,), (2026,)))
    summary = backtest.check(frame)
    assert summary["races"] == 7 and [p["races"] for p in summary["periods"]] == [3, 4]
    late = summary["periods"][1]["model"]
    assert late["typical_chance"] == pytest.approx(np.exp(-late["log_loss"]["value"]), abs=1e-3)
    assert backtest.variants()["small"] == ("quali_position", "driver_points_form")
    assert [w["input"] for w in summary["without"]] == list(podium.INPUTS)
    for m in backtest.METRICS:
        assert summary["difference"][m]["value"] == pytest.approx(summary["model"][m]["value"] - summary["baseline"][m]["value"], abs=2e-4)
        assert summary["model"][m]["low"] <= summary["model"][m]["value"] <= summary["model"][m]["high"]
    text = json.dumps(summary)
    assert not any(d in text for d in frame.driver_id.unique()) and '"round"' not in text


def test_rehearsal_of_the_first_three_rounds_of_2027(sandbox, tmp_path, monkeypatch):
    """Invented results for 2027 rounds 1-3: what each model trains on, what is saved, and that saved files stay as they were."""
    store, out = tmp_path / "pred", tmp_path / "api"
    season = data.load_season()
    rng = np.random.default_rng(2027)
    past_races = set(data.load_results().query("session == 'R'")[["season", "round"]].itertuples(index=False, name=None))
    assert {s for s, _ in past_races} == {2021, 2022, 2023, 2024, 2025, 2026}
    races_in = lambda frame: set(frame[["season", "round"]].itertuples(index=False, name=None))

    trained, boosters, real_train, real_fit = [], {}, model.train, podium.fit

    def spy_train(frame, features, objective=model.OBJECTIVE, target="finish", seed=7):
        rows = frame.dropna(subset=[target])
        trained.append(("title" if target == "finish" else "qualifying", races_in(rows)))
        # the expected qualifying positions repeat the same old races every time, so identical data is only fitted once
        content = pd.util.hash_pandas_object(rows[[*features, target, "season", "round"]], index=False).to_numpy().tobytes()
        key = (target, tuple(features), objective, seed, content)
        if key not in boosters:
            boosters[key] = real_train(frame, features, objective, target, seed)
        return boosters[key]

    def spy_fit(past, inputs=tuple(podium.INPUTS), penalty=podium.PENALTY):
        trained.append(("podium" if len(inputs) > 1 else "baseline", races_in(past[past.finish.notna()])))
        return real_fit(past, inputs, penalty)
    monkeypatch.setattr(model, "train", spy_train)
    monkeypatch.setattr(podium, "fit", spy_fit)

    def run(now):
        """One pipeline run. Returns the races each forecast was trained on."""
        trained.clear()
        publish.Site(now, out, store).build()
        used = {}
        for name, races in trained:  # qualifying is also fitted once per past race; the forecast itself uses the most races
            used[name] = max(used.get(name, set()), races, key=len)
        return used

    def files():
        return {f.name: f.read_bytes() for f in (store / "2027").glob("*.json")}

    def add_qualifying(race, order):
        path = sandbox / "qualifying.csv"
        rows = pd.DataFrame([{"season": 2027, "round": race["round"], "driver_id": d["driver_id"], "driver_name": d["driver_name"],
                              "constructor_id": d["constructor_id"], "position": i, "quali_gap": (i - 1) / 10}
                             for i, d in enumerate(order, 1)])
        kept = [t[t["round"] != race["round"]] for t in [pd.read_csv(path)]] if path.exists() else []
        pd.concat([*kept, rows]).to_csv(path, index=False)

    def add_result(race, order, qualified):
        slots = {d["driver_id"]: i for i, d in enumerate(qualified, 1)}
        sessions = [("R", model.RACE_POINTS)] + ([("S", model.SPRINT_POINTS)] if race["is_sprint"] else [])
        rows = pd.DataFrame([{"season": 2027, "round": race["round"], "race_name": race["name"], "circuit_id": race["circuit_id"],
                              "driver_id": d["driver_id"], "driver_name": d["driver_name"], "constructor_id": d["constructor_id"],
                              "constructor_name": d["constructor_name"], "grid": slots[d["driver_id"]], "finish": i,
                              "points": float(points[i - 1]) if i <= len(points) else 0.0, "status": "Finished", "session": session,
                              "quali_gap": (slots[d["driver_id"]] - 1) / 10, "quali_pos": slots[d["driver_id"]]}
                             for session, points in sessions for i, d in enumerate(order, 1)])
        pd.concat([data.load_results(), rows]).to_csv(sandbox / "results.csv", index=False)

    shuffled = lambda: [season["drivers"][i] for i in rng.permutation(len(season["drivers"]))]
    frozen, title_file = {}, lambda n: f"round_{n:02d}_title.json"
    for race in season["races"][:3]:
        n = race["round"]
        allowed = past_races | {(2027, r) for r in range(1, n)}  # everything before this race, and nothing else
        freeze, start = due.freeze_time(race), datetime.fromisoformat(race["race_start_utc"])
        qualifying = datetime.fromisoformat(race["quali_start_utc"])

        # before the weekend: the qualifying forecast, and the title chances after the round before
        used = run(freeze - timedelta(hours=1))
        assert used["qualifying"] == used["title"] == allowed and "podium" not in used
        assert all(races <= allowed for _, races in trained)
        assert set(files()) == set(frozen) | {f"round_{n:02d}_qualifying.json", title_file(n - 1)}
        assert {name: files()[name] for name in frozen} == frozen

        # after qualifying: the podium
        qualified, frozen = shuffled(), files()
        add_qualifying(race, qualified)
        used = run(qualifying + timedelta(hours=2))
        assert used["podium"] == used["baseline"] == allowed
        assert all(races <= allowed for _, races in trained)
        now = files()
        assert set(now) == set(frozen) | {f"round_{n:02d}_podium.json"}
        assert {name: now[name] for name in frozen} == frozen  # qualifying results changed nothing published before
        saved = json.loads(now[f"round_{n:02d}_podium.json"])
        assert saved["trained_on"]["races"] == len(allowed)
        assert saved["settings"] == {"inputs": list(podium.INPUTS), "baseline_inputs": ["quali_position"], "penalty": podium.PENALTY}
        for place in podium.PLACES:
            assert sum(row[place] for row in saved["rows"]) == pytest.approx(1, abs=1e-4)
        assert saved["baseline_podium"] == [d["driver_id"] for d in qualified[:3]]

        # once the race is under way, late corrections to this qualifying and to the last results change nothing
        frozen = now
        kept = (sandbox / "results.csv").read_bytes()
        table = data.load_results()
        recent = table.season == table.season.max()
        table.loc[recent, "finish"] = 23 - table.loc[recent, "finish"]
        table.to_csv(sandbox / "results.csv", index=False)
        add_qualifying(race, qualified[::-1])
        run(start + timedelta(minutes=5))
        assert files() == frozen
        (sandbox / "results.csv").write_bytes(kept)
        add_qualifying(race, qualified)

        # the result comes in: scored against the frozen podiums, title chances saved for this round
        order = shuffled()
        add_result(race, order, qualified)
        used = run(start + timedelta(hours=6))
        assert used["title"] == allowed | {(2027, n)}  # retrained with this race
        now = files()
        assert {name: now[name] for name in frozen} == frozen
        assert title_file(n) in now
        score = read(out, "podium-score")
        assert score["races"] == n and score["missed"] == []
        actual = [d["driver_id"] for d in order[:3]]
        assert score["rounds"][-1]["actual"] == actual
        assert score["rounds"][-1]["model"]["drivers"] == len(set(saved["model_podium"]) & set(actual))
        history = read(out, "title-history")["rounds"]
        assert [r["round"] for r in history] == list(range(n + 1))
        points = {r["driver_id"]: r["points"] for r in json.loads(now[title_file(n)])["drivers"]}
        assert sum(points.values()) == data.load_results().query("season == 2027").points.sum()
        frozen = now
    assert len([name for name in frozen if name.endswith("_podium.json")]) == 3


def test_a_finished_sprint_is_not_simulated_again(sandbox, tmp_path, monkeypatch):
    season = data.load_season()
    race = season["races"][0]
    assert race["is_sprint"]
    seen = []
    real = title.simulate
    monkeypatch.setattr(title, "simulate", lambda points, strength, teams, sprints, **k: seen.append(sprints) or real(points, strength, teams, sprints, n=50, **k))
    rows = pd.DataFrame([{"season": 2027, "round": 1, "race_name": race["name"], "circuit_id": race["circuit_id"], "driver_id": d["driver_id"],
                          "driver_name": d["driver_name"], "constructor_id": d["constructor_id"], "constructor_name": d["constructor_name"],
                          "grid": i, "finish": i, "points": 0, "status": "Finished", "session": "S"} for i, d in enumerate(season["drivers"], 1)])
    for extra in ([], [rows]):
        pd.concat([data.load_results(), *extra]).to_csv(sandbox / "results.csv", index=False)
        site = publish.Site(PRESEASON, tmp_path / "api", tmp_path / "pred")
        site.title_forecast(*site.standings())
    assert seen[0][0] is True and seen[1][0] is False and seen[0][1:] == seen[1][1:]


def test_eda_chart_data():
    results = data.load_results()
    results = results[results.season.isin(eda.SEASONS)]
    frame = model.build_features(results)
    frame["quali_surprise"] = frame.quali_position.rank() % 17 - 8  # stands in for the slow out-of-sample forecast
    charts = eda.build(eda.prepare(frame), results)["charts"]
    json.dumps(charts, allow_nan=False)
    races = results[results.session == "R"]
    assert charts["podium_by_qualifying"]["races"] == races.groupby(["season", "round"]).ngroups
    table = charts["podium_by_qualifying"]["data"]
    assert sum(r["podium"] * r["drivers"] for r in table) == pytest.approx((races.finish <= 3).sum(), abs=1)

    check = charts["podium_by_surprise"]["check"]
    assert all(check[k]["low"] <= check[k]["effect"] <= check[k]["high"] for k in ("before_form", "after_form"))

    # champions and leaders, worked out separately from the chart code
    official = results[results.session.isin(["R", "S"])]
    for kind, column in eda.KINDS.items():
        won = 0
        for season in charts["champion_gap"]["data"][kind]:
            year = official[official.season == season["season"]]
            total = year.groupby(column).points.sum().sort_values(ascending=False)
            assert season["champion"] == total.index[0]
            assert season["final_gap"] == pytest.approx(total.iloc[0] - total.iloc[1])
            half = year[year["round"] <= sorted(year["round"].unique())[int(year["round"].nunique() * 0.5) - 1]]
            won += half.groupby(column).points.sum().idxmax() == total.index[0]
        row = next(r for r in charts["leader_wins"]["data"][kind] if r["after"] == "50%")
        assert (row["won"], row["of"]) == (won, 6)

    # the 2027 chances must come from the live forecast, never from a copy
    assert charts["title_chances"]["live"] == "title-forecast" and "data" not in charts["title_chances"]


def test_publishing_keeps_the_eda_charts(sandbox, tmp_path):
    out = tmp_path / "api"
    out.mkdir()
    (out / "eda.json").write_text('{"kept": 1}', encoding="utf-8")
    site = publish.Site(PRESEASON, out, tmp_path / "pred")
    site.make_predictions = lambda: None
    site.build()
    assert read(out, "eda") == {"kept": 1}
    site.build(charts={"new": 2})  # what the update job does
    assert read(out, "eda") == {"new": 2}
    assert read(out, "title-forecast")["season"] == 2027


@pytest.mark.parametrize("own_effect", [0.0, -0.25])
def test_surprise_check_separates_surprise_from_form(own_effect):
    """Invented races where surprise follows form. Its own effect is either nothing or real, and the check must tell."""
    rng = np.random.default_rng(1)
    rows = []
    for race in range(130):
        form = rng.uniform(0, 20, 20)
        position = np.argsort(np.argsort(-form + rng.normal(0, 6, 20))) + 1.0
        surprise = np.argsort(np.argsort(-form)) + 1.0 - position
        chance = 1 / (1 + np.exp(-(-2.0 - 0.3 * position + 0.2 * form + own_effect * surprise)))
        rows.append(pd.DataFrame({"race": race, "podium": rng.uniform(size=20) < chance, "quali_position": position, "quali_surprise": surprise,
                                  "driver_points_form": form, "team_points_form": np.clip(form + rng.normal(0, 3, 20), 0, None)}))
    check = eda.surprise_check(pd.concat(rows, ignore_index=True), n=200)
    assert check["before_form"]["low"] > 0
    assert (check["after_form"]["low"] > 0) == (own_effect != 0)
    assert check["after_form"]["high"] > 0
