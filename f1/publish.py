"""Write the static JSON the website reads (frontend/public/api).

Predictions are stored once in data_ref/predictions/<season>/ and frozen:
qualifying and pre-qualifying files stop changing when qualifying starts, post-qualifying files
when the race starts. Only those frozen files are ever scored.
"""
from __future__ import annotations

import json
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from f1 import backtest, data, model, schedule, title
from f1.due import current_race, freeze_time

OUT = data.ROOT / "frontend" / "public" / "api"
MODES = ("prequali", "postquali")


def _time(value: str) -> datetime:
    return datetime.fromisoformat(value)


def _round(value, digits=4):
    return None if value is None or pd.isna(value) else round(float(value), digits)


def _int(value):
    return None if value is None or pd.isna(value) else int(value)


class Site:
    def __init__(self, now: datetime | None = None, out: Path = OUT, predictions: Path | None = None,
                 season: dict | None = None):
        self.now = now or datetime.now(timezone.utc)
        self.out = Path(out)
        self.predictions = predictions
        self.season = season or data.load_season()
        self.archived = bool(self.season.get("archived"))  # a past season: show what was published, predict nothing
        self.year = self.season["season"]
        self.results = data.load_results()
        self.qualifying = data.load_qualifying(self.year)
        self.store = Path(predictions or data.DATA / "predictions") / str(self.year)
        self.current = self.results[self.results.season == self.year]
        self.done = sorted(int(r) for r in self.current[self.current.session == "R"]["round"].unique())
        self.races = data.active_races(self.season)
        self.drivers = {d["driver_id"]: d for d in self.season["drivers"]}

    def write(self, path: str, payload) -> None:
        self.files[path] = json.dumps(payload, ensure_ascii=False, allow_nan=False)

    def existing(self) -> dict[str, str]:
        return {f.relative_to(self.out).with_suffix("").as_posix(): f.read_text(encoding="utf-8")
                for f in self.out.rglob("*.json")} if self.out.exists() else {}

    def next_session(self) -> str | None:
        for race in self.races:
            for moment in (freeze_time(race), _time(race["race_start_utc"])):
                if moment > self.now:
                    return moment.isoformat()
        return None

    # ── predictions ─────────────────────────────────────────────────────────
    def next_race(self) -> dict | None:
        """The race the site is about: the next one, or the one just run until its result is in."""
        return current_race(self.races, set(self.done), self.now)

    def stored(self, rnd: int, mode: str) -> dict | None:
        file = self.store / f"round_{rnd:02d}_{mode}.json"
        return json.loads(file.read_text(encoding="utf-8")) if file.exists() else None

    def entry_list(self, race: dict, quali: pd.DataFrame) -> pd.DataFrame:
        if quali.empty:
            rows = [{**d} for d in self.season["drivers"]]
        else:
            rows = [{"driver_id": q.driver_id, "constructor_id": q.constructor_id, "driver_name": q.driver_name,
                     "quali_pos": q.position, "quali_gap": q.quali_gap} for q in quali.itertuples()]
        return pd.DataFrame(rows).assign(season=self.year, round=race["round"], circuit_id=race["circuit_id"],
                                         race_name=race["name"], session="R")

    def make_predictions(self) -> None:
        """Create or refresh the next race's predictions while they are still allowed to change."""
        race = self.next_race()
        if race is None:
            return
        rnd = race["round"]
        quali = self.qualifying[self.qualifying["round"] == rnd]
        before_quali = self.now < freeze_time(race)  # sprint qualifying on sprint weekends
        before_race = self.now < _time(race["race_start_utc"])
        history = self.results[(self.results.season < self.year) | (self.results["round"] < rnd)]

        def frame_for(entries: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
            frame = model.add_expected_quali(model.build_features(history, entries))
            is_next = (frame.season == self.year) & (frame["round"] == rnd)
            return frame[~is_next], frame[is_next].copy()

        if before_quali:
            past, field = frame_for(self.entry_list(race, quali.iloc[0:0]))
            booster = model.train(past, model.Q_FEATURES, target="quali_position")
            self.save(race, "qualifying", model.predict(booster, field, model.Q_FEATURES), 0.0)
            booster = model.train(past, model.PRE_FEATURES)
            self.save(race, "prequali", model.predict(booster, field, model.PRE_FEATURES), 0.0)
        elif before_race and not quali.empty:
            past, field = frame_for(self.entry_list(race, quali))
            frozen = self.stored(rnd, "qualifying")
            if frozen:  # the surprise is measured against the forecast that was published
                ranks = {r["driver_id"]: i for i, r in enumerate(frozen["rows"], 1)}
                field["expected_quali"] = field.driver_id.map(ranks).astype(float)
                field["quali_surprise"] = field.expected_quali - field.quali_position
            booster = model.train(past, model.POST_FEATURES)
            self.save(race, "postquali", model.predict(booster, field, model.POST_FEATURES), model.quali_weight(booster))

    def save(self, race: dict, mode: str, ranked: pd.DataFrame, alpha: float) -> None:
        rnd, rows = race["round"], []
        pre = self.stored(rnd, "prequali") if mode == "postquali" else None
        pre_rank = {r["driver_id"]: i for i, r in enumerate(pre["rows"])} if pre else {}
        for position, row in enumerate(ranked.itertuples()):
            item = {"season": self.year, "round": rnd, "race_name": race["name"], "circuit_id": race["circuit_id"],
                    "driver_id": row.driver_id, "constructor_id": row.constructor_id,
                    "final_score": _round(row.score), "rationale": row.rationale}
            if mode == "postquali":
                item["pace_vs_grid"] = pre_rank.get(row.driver_id, position) - position
            rows.append(item)
        old = self.stored(rnd, mode)
        if old and [r["driver_id"] for r in old["rows"]] == [r["driver_id"] for r in rows]:
            return  # same forecast: keep the original timestamp
        payload = {"round": rnd, "race_name": race["name"], "circuit_id": race["circuit_id"], "mode": mode, "alpha": alpha,
                   "created_at": self.now.isoformat(timespec="seconds"), "rows": rows}
        self.store.mkdir(parents=True, exist_ok=True)
        (self.store / f"round_{rnd:02d}_{mode}.json").write_text(
            json.dumps(payload, indent=1, ensure_ascii=False), encoding="utf-8")

    def qualifying_check(self, rnd: int) -> dict | None:
        """The frozen qualifying forecast, with the real positions once they exist."""
        stored = self.stored(rnd, "qualifying")
        if not stored:
            return None
        table = self.qualifying[self.qualifying["round"] == rnd]
        actual = {d: int(p) for d, p in zip(table.driver_id, table.position)}
        result = None
        if actual:
            order = [r["driver_id"] for r in stored["rows"]]
            s = backtest.score(order, actual)
            result = {"mae": round(s["mae"], 2), "pole_correct": bool(s["p1_hit"]), "top3_hits": round(s["top3_hit"] * 3),
                      "rows": [{"driver_id": d, "constructor_id": c, "finish_position": p}
                               for p, d, c in sorted(zip(table.position.astype(int), table.driver_id, table.constructor_id))]}
        return {**stored, "actual": result}

    # ── championship ────────────────────────────────────────────────────────
    def title_forecast(self, drivers: list[dict], constructors: list[dict]) -> dict:
        remaining = [r for r in self.races if r["round"] not in self.done]
        entries = pd.DataFrame(drivers).sort_values("driver_id", ignore_index=True)  # the draw must not depend on the standings order
        race = {"round": remaining[0]["round"] if remaining else 99, "circuit_id": ""}
        field = entries.assign(season=self.year, round=race["round"], circuit_id="", session="R", grid=np.nan,
                               finish=np.nan, points=np.nan, quali_gap=np.nan, quali_pos=np.nan)
        history = self.results[(self.results.season < self.year) | (self.results["round"] < race["round"])]
        frame = model.build_features(history, field)
        upcoming = (frame.season == self.year) & (frame["round"] == race["round"])
        scores = title.driver_scores(frame[~upcoming], frame[upcoming])
        out = title.simulate(entries.points.to_numpy(), title.strengths(entries.driver_id.map(scores).to_numpy()),
                             entries.constructor_id.to_numpy(), [r["is_sprint"] for r in remaining],
                             team_points={c["constructor_id"]: c["points"] for c in constructors})

        def board(items, ids, part, keys):
            rows = [{**{k: x[k] for k in keys}, "points": x["points"],
                     "chance": round(float(part["chance"][i]), 4), "expected_points": round(float(part["expected"][i])),
                     "low": round(float(part["low"][i])), "high": round(float(part["high"][i]))}
                    for i, x in ((ids.index(x[keys[0]]), x) for x in items)]
            return sorted(rows, key=lambda r: (-r["chance"], -r["expected_points"], r[keys[0]]))
        last = self.results[self.results.session == "R"].iloc[-1]
        driver_rows = board(drivers, list(entries.driver_id), out["drivers"], ["driver_id", "driver_name", "constructor_id", "constructor_name"])
        team_rows = board(constructors, list(out["team_names"]), out["teams"], ["constructor_id", "constructor_name"])
        return {"season": self.year, "rounds_completed": len(self.done), "races_remaining": len(remaining),
                "simulations": title.SIMULATIONS, "form_through": f"{last.race_name} {last.season}",
                "model_versions": len(title.SEEDS), "close_margin": title.CLOSE_MARGIN,
                "verdict": {"drivers": title.verdict({r["driver_name"]: r["chance"] for r in driver_rows}),
                            "constructors": title.verdict({r["constructor_name"]: r["chance"] for r in team_rows})},
                "drivers": driver_rows, "constructors": team_rows}

    # ── calendar ────────────────────────────────────────────────────────────
    def calendar(self) -> list[dict]:
        races = []
        for race in self.races:
            rnd, start, quali = race["round"], _time(race["race_start_utc"]), _time(race["quali_start_utc"])
            pre, post = self.stored(rnd, "prequali"), self.stored(rnd, "postquali")
            if self.archived:  # only what was actually published before the race
                pre_at, post_at = pre and pre["created_at"], post and post["created_at"]
            else:
                pre_at = pre["created_at"] if pre else (freeze_time(race) - timedelta(days=2)).isoformat()
                post_at = post["created_at"] if post else (quali + timedelta(hours=3)).isoformat()
            # completed as soon as the result is stored, not after a fixed delay
            result_at = (start + timedelta(hours=2 if rnd in self.done else 14)).isoformat()
            available = {k: v is not None and self.now >= _time(v) for k, v in
                         (("prequali", pre_at), ("postquali", post_at), ("result", result_at))}
            phase = ("completed" if available["result"] else "postquali" if available["postquali"]
                     else "prequali" if available["prequali"] else "upcoming")
            sprint = race["sprint_start_utc"]
            races.append({
                "round": rnd, "name": race["name"], "short": race["short"], "date": race["date"],
                "is_sprint": race["is_sprint"], "sprint_quali_start_utc": race.get("sprint_quali_start_utc"),
                "sprint_start_utc": sprint,
                "sprint_end_utc": (_time(sprint) + timedelta(hours=1)).isoformat() if sprint else None,
                "quali_start_utc": race["quali_start_utc"], "quali_end_utc": (quali + timedelta(hours=1)).isoformat(),
                "race_start_utc": race["race_start_utc"], "race_end_utc": (start + timedelta(hours=2)).isoformat(),
                "prequali_at_utc": pre_at, "postquali_at_utc": post_at, "result_at_utc": result_at,
                "prequali_available": available["prequali"], "postquali_available": available["postquali"],
                "result_available": available["result"], "phase": phase,
                "has_qualifying_prediction": self.stored(rnd, "qualifying") is not None,
            })
        return races

    # ── standings, results, drivers ─────────────────────────────────────────
    def standings(self) -> tuple[list[dict], list[dict]]:
        table = self.current[self.current.session.isin(("R", "S"))]
        race = table[table.session == "R"]
        entries = dict(self.drivers)
        for row in table.sort_values("round").itertuples():  # latest team, plus any stand-in
            entries[row.driver_id] = {**entries.get(row.driver_id, {}), "driver_id": row.driver_id,
                                      "driver_name": row.driver_name, "constructor_id": row.constructor_id,
                                      "constructor_name": row.constructor_name}
        drivers = []
        for did, d in entries.items():
            mine = table[table.driver_id == did]
            gp = race[race.driver_id == did]
            drivers.append({
                "driver_id": did, "driver_name": d["driver_name"], "driver_number": d.get("driver_number"),
                "constructor_id": d["constructor_id"], "constructor_name": d["constructor_name"],
                "points": float(mine.points.sum()),
                "sprint_points": float(mine[mine.session == "S"].points.sum()), "race_points": float(gp.points.sum()),
                "wins": int((gp.finish == 1).sum()), "podiums": int((gp.finish <= 3).sum()),
            })
        teams = {d["constructor_id"]: d["constructor_name"] for d in self.season["drivers"]}
        constructors = []
        for tid, name in teams.items():
            mine = table[table.constructor_id == tid]
            gp = race[race.constructor_id == tid]
            constructors.append({
                "constructor_id": tid, "constructor_name": name, "points": float(mine.points.sum()),
                "sprint_points": float(mine[mine.session == "S"].points.sum()),
                "race_points": float(gp.points.sum()), "wins": int((gp.finish == 1).sum()),
            })
        for board in (drivers, constructors):
            board.sort(key=lambda x: (-x["points"], -x["wins"]))
            for position, item in enumerate(board, 1):
                item["position"] = position
        return drivers, constructors

    def race_results(self) -> list[dict]:
        def row(r):
            status = str(r.status) if pd.notna(r.status) and r.status else "Finished"
            if status.startswith("+"):
                status = "Lapped"
            if status not in ("Finished", "Lapped"):
                status = {"Did not start": "DNS", "Withdrawn": "DNS", "Disqualified": "DSQ"}.get(status, "DNF")
            return {"driver_id": r.driver_id, "driver_name": r.driver_name, "constructor_name": r.constructor_name,
                    "constructor_id": r.constructor_id, "finish_position": _int(r.finish),
                    "grid_position": _int(r.grid), "points": float(r.points), "status": status}
        out = []
        for rnd in self.done:
            here = self.current[self.current["round"] == rnd]
            gp = [row(r) for r in here[here.session == "R"].sort_values("finish").itertuples()]
            sprint = [row(r) for r in here[here.session == "S"].sort_values("finish").head(8).itertuples()]
            out.append({"round": rnd, "name": here.race_name.iloc[0], "winner": gp[0]["driver_name"],
                        "podium": gp, "sprint_podium": sprint, "is_sprint": bool(sprint), "status": "completed"})
        return out

    def accuracy(self, rnd: int, results: list[dict]) -> dict:
        actual = [r["driver_id"] for r in next(x for x in results if x["round"] == rnd)["podium"][:3]]
        stored = self.stored(rnd, "postquali") or self.stored(rnd, "prequali")
        predicted = [r["driver_id"] for r in stored["rows"][:3]] if stored else []
        return {"round": rnd, "predicted_top3": predicted, "actual_top3": actual,
                "hits": len(set(predicted) & set(actual)),
                "p1_correct": bool(predicted) and predicted[0] == actual[0],
                "has_result": True, "has_prediction": bool(predicted)}

    def profile(self, standing: dict, results: list[dict]) -> dict:
        rounds, errors = [], {"prequali": [], "postquali": []}
        for race in results:
            mine = next((r for r in race["podium"] if r["driver_id"] == standing["driver_id"]), None)
            if not mine:
                continue
            finish, grid = mine["finish_position"], mine["grid_position"]
            item = {"round": race["round"], "race_name": race["name"], "finish_position": finish,
                    "grid_position": grid, "position_delta": grid - finish if grid and finish else None,
                    "points": mine["points"], "status": mine["status"]}
            for mode in MODES:
                stored = self.stored(race["round"], mode)
                ids = [r["driver_id"] for r in stored["rows"]] if stored else []
                rank = ids.index(standing["driver_id"]) + 1 if standing["driver_id"] in ids else None
                item[f"{mode}_rank"] = rank
                item[f"{mode}_error"] = abs(rank - finish) if rank and finish else None
                if item[f"{mode}_error"] is not None:
                    errors[mode].append(item[f"{mode}_error"])
            rounds.append(item)
        finishes = [r["finish_position"] for r in rounds if r["finish_position"]]
        accuracy = {}
        for mode, e in errors.items():
            accuracy[f"{mode}_mae"] = round(float(np.mean(e)), 2) if e else None
            accuracy[f"{mode}_within2_rate"] = round(float(np.mean([x <= 2 for x in e])), 3) if e else None
        return {**standing, "avg_finish": round(float(np.mean(finishes)), 1) if finishes else None,
                "best_finish": min(finishes) if finishes else None,
                "dnf_count": sum(r["status"] in ("DNF", "DNS", "DSQ") for r in rounds),
                "rounds": rounds, "accuracy": accuracy}

    # ── metrics ─────────────────────────────────────────────────────────────
    def metrics(self, results: list[dict], scores: pd.DataFrame) -> dict:
        rounds = []
        for race in results:
            finish = {r["driver_id"]: r["finish_position"] for r in race["podium"]}
            entry = {"round": race["round"]}
            for mode in MODES:
                stored = self.stored(race["round"], mode)
                if stored:
                    s = backtest.score([r["driver_id"] for r in stored["rows"]], finish)
                    entry[mode] = {**{k: s[k] for k in ("ndcg", "top3_hit", "mae")}, "alpha": stored["alpha"]}
            if len(entry) == 3:
                rounds.append(entry)
        label = f"{self.year} predictions, frozen before each race"
        source = "live"
        if not rounds:  # pre-season: show last season's walk-forward backtest, labelled as such
            last = int(scores.season.max())
            source, label = "backtest", f"{last} walk-forward backtest"
            for rnd, group in scores[scores.season == last].groupby("round"):
                by_model = group.set_index("model")
                rounds.append({"round": int(rnd), **{
                    mode: {"ndcg": float(by_model.ndcg[mode]), "top3_hit": float(by_model.top3_hit[mode]),
                           "mae": float(by_model.mae[mode]),
                           "alpha": float(by_model.quali_weight[mode]) if mode == "postquali" else 0.0}
                    for mode in MODES}})
        overall = {mode: {k: round(float(np.mean([r[mode][k] for r in rounds])), 4)
                          for k in ("ndcg", "top3_hit", "mae", "alpha")} for mode in MODES}
        return {"season": self.year, "source": source, "label": label, "rounds": rounds, "overall": overall}

    # ── build ───────────────────────────────────────────────────────────────
    def pages(self, scores: pd.DataFrame) -> tuple[list[dict], list[dict]]:
        """The pages every season has: calendar, standings, results, drivers, predictions, accuracy."""
        calendar, results = self.calendar(), self.race_results()
        drivers, constructors = self.standings()
        cancelled = [{"name": r["name"], "short": r["short"], "date": r["date"]}
                     for r in self.season["races"] if r.get("cancelled")]
        self.write("calendar", {"season": self.year, "races": calendar, "cancelled": cancelled})
        self.write("standings/drivers", {"season": self.year, "drivers": drivers})
        self.write("standings/constructors", {"season": self.year, "constructors": constructors})
        self.write("race-results", {"season": self.year, "races": results})
        for standing in drivers:
            self.write(f"drivers/{standing['driver_id']}", self.profile(standing, results))

        history = []
        for race in self.races:
            rnd = race["round"]
            check = self.qualifying_check(rnd)
            if check:
                self.write(f"predictions/{rnd}/qualifying", check)
            stored = {mode: self.stored(rnd, mode) for mode in MODES}
            for mode, payload in stored.items():
                if payload:
                    self.write(f"predictions/{rnd}/{mode}", payload)
            latest = stored["postquali"] or stored["prequali"]
            if latest:
                history += [{"round": rnd, "race_name": race["name"], "driver_id": r["driver_id"],
                             "constructor_id": r["constructor_id"], "type": latest["mode"], "predicted_pos": i,
                             "final_score": r["final_score"], "alpha": latest["alpha"],
                             "created_at": latest["created_at"]}
                            for i, r in enumerate(latest["rows"], 1)] if rnd in self.done else []
        self.write("predictions/history", history)

        accuracy = [self.accuracy(r, results) for r in self.done]
        accuracy = [a for a in accuracy if a["has_prediction"]]
        for item in accuracy:
            self.write(f"predictions/{item['round']}/accuracy", item)
        self.write("predictions/accuracy", accuracy)
        self.write("metrics", self.metrics(results, scores))
        return drivers, constructors

    def build(self, scores: pd.DataFrame | None = None, charts: dict | None = None) -> None:
        """`charts` is the exploratory chart data. Without it, the published copy is kept."""
        if scores is None:
            scores = backtest.walk_forward(self.results)
        self.make_predictions()
        self.files: dict[str, str] = {}
        drivers, constructors = self.pages(scores)
        self.write("title-forecast", self.title_forecast(drivers, constructors))
        self.write("backtest", backtest.summarise(scores))  # same numbers as docs/backtest.md
        if charts is not None:
            self.write("eda", charts)
        elif "eda" in self.existing():
            self.files["eda"] = self.existing()["eda"]
        upcoming = self.next_race()
        if upcoming:
            pre = self.stored(upcoming["round"], "prequali")
            post = self.stored(upcoming["round"], "postquali")
            for path, payload in (("predictions/next/prequali", pre), ("predictions/next/postquali", post)):
                if payload:
                    self.write(path, payload)

        # past seasons live under api/<year>/ with the same layout
        past = schedule.archived_seasons(self.store.parent)
        for year in past:
            archive = Site(self.now, self.out, self.predictions, schedule.load_archive(year))
            archive.files = {}
            archive.pages(scores)
            self.files.update({f"{year}/{path}": text for path, text in archive.files.items()})
        self.write("seasons", {"current": self.year, "past": past})

        # Keep the last run time when nothing else changed, so a run with no new data leaves the files untouched.
        old = self.existing()
        old_status = json.loads(old["status"]) if "status" in old else {}
        same = {k: v for k, v in old.items() if k != "status"} == self.files
        stamp = old_status.get("last_pipeline_run") if same else None
        self.write("status", {"status": "idle", "last_pipeline_run": stamp or self.now.isoformat(timespec="seconds"),
                              "next_scheduled": self.next_session(), "rounds_completed": len(self.done)})
        if old == self.files:
            return
        shutil.rmtree(self.out, ignore_errors=True)
        for path, text in self.files.items():
            file = self.out / f"{path}.json"
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text(text, encoding="utf-8")

    def stale_rounds(self) -> list[int]:
        """Races that finished more than three days ago but have no results."""
        return [r["round"] for r in self.races
                if r["round"] not in self.done and _time(r["race_start_utc"]) < self.now - timedelta(days=3)]
