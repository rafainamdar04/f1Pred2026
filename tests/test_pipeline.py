import json
import shutil
from datetime import datetime, timedelta, timezone

import numpy as np
import pandas as pd
import pytest

from f1 import backtest, data, model, publish, title

PRESEASON = datetime(2026, 12, 26, tzinfo=timezone.utc)


@pytest.fixture(scope="module")
def scores():
    results = data.load_results()
    return backtest.walk_forward(results[results.season >= 2025])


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
    return rows.set_index("driver_id")[sorted({*model.PRE_FEATURES, *model.Q_FEATURES})].sort_index()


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


def test_preseason_site(sandbox, tmp_path, scores):
    out = tmp_path / "api"
    publish.Site(PRESEASON, out, tmp_path / "pred").build(scores)
    calendar = read(out, "calendar")
    assert calendar["season"] == 2027 and len(calendar["races"]) == 24
    assert sum(r["is_sprint"] for r in calendar["races"]) == 10
    prediction = read(out, "predictions/next/prequali")
    assert prediction["round"] == 1 and prediction["mode"] == "prequali" and len(prediction["rows"]) == 22
    assert not (out / "predictions/next/postquali.json").exists()
    drivers = read(out, "standings/drivers")["drivers"]
    assert len(drivers) == 22 and all(d["points"] == 0 for d in drivers)
    assert read(out, "status")["rounds_completed"] == 0
    assert read(out, "metrics")["source"] == "backtest"
    qualifying = read(out, "predictions/1/qualifying")
    assert len(qualifying["rows"]) == 22 and qualifying["actual"] is None
    forecast = read(out, "title-forecast")
    assert forecast["races_remaining"] == 24
    for board in ("drivers", "constructors"):
        assert sum(r["chance"] for r in forecast[board]) == pytest.approx(1, abs=0.01)
    # a later run with no new data changes nothing, so the update job has nothing to commit
    stamp = read(out, "status")["last_pipeline_run"]
    publish.Site(PRESEASON + timedelta(days=1), out, tmp_path / "pred").build(scores)
    assert read(out, "status")["last_pipeline_run"] == stamp


def test_predictions_freeze_and_live_scoring(sandbox, tmp_path, scores):
    out, store = tmp_path / "api", tmp_path / "pred"
    publish.Site(PRESEASON, out, store).build(scores)
    first = read(out, "predictions/next/prequali")
    first_quali = read(out, "predictions/1/qualifying")
    season = data.load_season()
    race = season["races"][0]
    quali = datetime.fromisoformat(race["quali_start_utc"])
    pd.DataFrame([{"season": 2027, "round": 1, "driver_id": d["driver_id"], "driver_name": d["driver_name"],
                   "constructor_id": d["constructor_id"], "position": i, "quali_gap": i / 10}
                  for i, d in enumerate(season["drivers"], 1)]).to_csv(sandbox / "qualifying.csv", index=False)

    publish.Site(quali + timedelta(hours=2), out, store).build(scores)
    assert read(out, "predictions/next/prequali") == first  # frozen once qualifying started
    assert read(out, "predictions/next/postquali")["alpha"] > 0
    checked = read(out, "predictions/1/qualifying")
    assert checked["rows"] == first_quali["rows"]
    assert len(checked["actual"]["rows"]) == 22 and checked["actual"]["mae"] >= 0

    rows = pd.DataFrame([{"season": 2027, "round": 1, "race_name": race["name"], "circuit_id": race["circuit_id"],
                          "driver_id": d["driver_id"], "driver_name": d["driver_name"],
                          "constructor_id": d["constructor_id"], "constructor_name": d["constructor_name"],
                          "grid": i, "finish": i, "points": 25 if i == 1 else 0, "status": "Finished",
                          "session": "R", "quali_gap": None} for i, d in enumerate(season["drivers"], 1)])
    pd.concat([data.load_results(), rows]).to_csv(sandbox / "results.csv", index=False)
    publish.Site(quali + timedelta(days=3), out, store).build(scores)
    assert read(out, "metrics")["source"] == "live"
    assert read(out, "status")["rounds_completed"] == 1
    assert read(out, "predictions/1/accuracy")["has_prediction"]
    assert read(out, "predictions/next/prequali")["round"] == 2
    assert read(out, "standings/drivers")["drivers"][0]["points"] == 25
    assert read(out, "predictions/2/qualifying")["round"] == 2  # the loop restarts for the next race
    assert read(out, "title-forecast")["races_remaining"] == 23


def test_no_prediction_is_created_after_the_fact(sandbox, tmp_path, scores):
    out = tmp_path / "api"
    after_quali = datetime.fromisoformat(data.load_season()["races"][0]["quali_start_utc"]) + timedelta(hours=1)
    publish.Site(after_quali, out, tmp_path / "pred").build(scores)
    assert not (out / "predictions/next/prequali.json").exists()
    assert not (out / "predictions/next/postquali.json").exists()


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


def test_first_download_replaces_history_and_copes_with_an_empty_season(sandbox, monkeypatch):
    def fake(season, kind):
        if season == 2027:
            return []
        base = {"season": str(season), "round": "1", "raceName": "Bahrain Grand Prix",
                "Circuit": {"circuitId": "bahrain"}}
        driver = {"Driver": {"driverId": "russell", "givenName": "George", "familyName": "Russell"},
                  "Constructor": {"constructorId": "mercedes", "name": "Mercedes"}}
        result = {**driver, "position": "1", "grid": "1", "points": "25", "status": "Finished"}
        key, item = {"results": ("Results", result), "sprint": ("SprintResults", result),
                     "qualifying": ("QualifyingResults", {**driver, "position": "1", "Q1": "1:30.000"})}[kind]
        return [{**base, key: [item]}]

    monkeypatch.setattr(data, "fetch_races", fake)
    table = data.ingest()
    assert sorted(table.season.unique()) == [2021, 2022, 2023, 2024, 2025, 2026]
    assert len(table) == 12 and (table[table.session == "R"].quali_gap == 0).all()
    assert (sandbox / ".backfilled").exists()
    assert data.load_qualifying(2027).empty


def test_title_simulation_respects_points_already_won():
    decided = title.simulate(np.array([100.0, 0, 0, 0]), np.zeros(4), np.array(["a", "a", "b", "b"]), [True], n=500)
    assert decided["drivers"]["chance"].tolist() == [1, 0, 0, 0]
    open_race = title.simulate(np.zeros(4), np.array([1.5, 0, 0, -1.5]), np.array(["a", "b", "b", "a"]), [False] * 5, n=4000)
    chance = open_race["drivers"]["chance"]
    assert chance[0] > chance[1] > chance[3]
    # one Grand Prix plus one sprint hands out a fixed number of points
    total = title.simulate(np.zeros(12), np.zeros(12), np.array(["a", "b"] * 6), [True], n=50)
    assert total["drivers"]["expected"].sum() == pytest.approx(101 + 36)
