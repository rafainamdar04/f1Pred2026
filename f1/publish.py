"""Write the static JSON the website reads (frontend/public/api).

Predictions are stored once in data_ref/predictions/<season>/ and frozen: the qualifying
file when qualifying starts, the podium file when the race starts. Only those frozen files are
ever scored. The title chances after each round are stored there too and never rewritten.
"""
from __future__ import annotations

import json
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from f1 import backtest, data, model, podium, schedule, title
from f1.due import current_race, freeze_time

OUT = data.ROOT / "frontend" / "public" / "api"
MODES = ("prequali", "postquali")  # the full race orders published in 2026, before the podium model
PODIUM_FROM = 2027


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
        self.modes = ("podium",) if self.year >= PODIUM_FROM else MODES  # which race predictions this season has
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

        def split(frame: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
            is_next = (frame.season == self.year) & (frame["round"] == rnd)
            return frame[~is_next], frame[is_next].copy()

        if before_quali:
            past, field = split(model.build_features(history, self.entry_list(race, quali.iloc[0:0])))
            booster = model.train(past, model.Q_FEATURES, target="quali_position")
            self.save_qualifying(race, model.predict(booster, field, model.Q_FEATURES))
        elif before_race and not quali.empty:
            past, field = split(model.add_expected_quali(model.build_features(history, self.entry_list(race, quali))))
            frozen = self.stored(rnd, "qualifying")
            if frozen:  # the surprise is measured against the forecast that was published
                ranks = {r["driver_id"]: i for i, r in enumerate(frozen["rows"], 1)}
                field["expected_quali"] = field.driver_id.map(ranks).astype(float)
                field["quali_surprise"] = field.expected_quali - field.quali_position
            self.save_podium(race, past, field)

    def _store(self, rnd: int, mode: str, payload: dict) -> None:
        data.write_text(self.store / f"round_{rnd:02d}_{mode}.json", json.dumps(payload, indent=1, ensure_ascii=False))

    def save_qualifying(self, race: dict, ranked: pd.DataFrame) -> None:
        rnd = race["round"]
        rows = [{"season": self.year, "round": rnd, "race_name": race["name"], "circuit_id": race["circuit_id"],
                 "driver_id": row.driver_id, "constructor_id": row.constructor_id,
                 "final_score": _round(row.score), "rationale": row.rationale} for row in ranked.itertuples()]
        old = self.stored(rnd, "qualifying")
        if old and [r["driver_id"] for r in old["rows"]] == [r["driver_id"] for r in rows]:
            return  # same forecast: keep the original timestamp
        self._store(rnd, "qualifying", {
            "round": rnd, "race_name": race["name"], "circuit_id": race["circuit_id"], "mode": "qualifying",
            "created_at": self.now.isoformat(timespec="seconds"), "rows": rows})

    def save_podium(self, race: dict, past: pd.DataFrame, field: pd.DataFrame) -> None:
        """The model's podium and the baseline's, in one file, so both are frozen together."""
        rnd = race["round"]
        fitted, simple = podium.fit(past), podium.fit(past, podium.BASELINE_INPUTS)
        ranked, baseline = podium.predict(fitted, field), podium.predict(simple, field)
        base = baseline.set_index("driver_id")
        chances = lambda row: {place: round(float(row[place]), 6) for place in podium.PLACES}
        rows = [{"driver_id": r["driver_id"], "constructor_id": r["constructor_id"], "quali_position": _int(r["quali_position"]),
                 **chances(r), "baseline": chances(base.loc[r["driver_id"]])} for r in ranked.to_dict("records")]
        last = past[past.finish.notna()].sort_values(["season", "round"]).iloc[-1]
        trained_on = {"races": fitted.races, "through": f"{last.race_name} {int(last.season)}"}
        old = self.stored(rnd, "podium")
        known = lambda table: {r["driver_id"]: (r["constructor_id"], r["quali_position"]) for r in table}
        if old and known(old["rows"]) == known(rows) and old["trained_on"] == trained_on:
            return  # same inputs: keep what was published
        self._store(rnd, "podium", {
            "round": rnd, "race_name": race["name"], "circuit_id": race["circuit_id"], "mode": "podium",
            "created_at": self.now.isoformat(timespec="seconds"), "trained_on": trained_on,
            "settings": {"inputs": list(podium.INPUTS), "baseline_inputs": list(podium.BASELINE_INPUTS), "penalty": podium.PENALTY},
            "model_podium": ranked.driver_id.tolist()[:3], "baseline_podium": baseline.driver_id.tolist()[:3], "rows": rows})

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
        sprints_run = set(self.current[self.current.session == "S"]["round"])  # already in the points
        entries = pd.DataFrame(drivers).sort_values("driver_id", ignore_index=True)  # the draw must not depend on the standings order
        race = {"round": remaining[0]["round"] if remaining else 99, "circuit_id": ""}
        field = entries.assign(season=self.year, round=race["round"], circuit_id="", session="R", grid=np.nan,
                               finish=np.nan, points=np.nan, quali_gap=np.nan, quali_pos=np.nan)
        history = self.results[(self.results.season < self.year) | (self.results["round"] < race["round"])]
        frame = model.build_features(history, field)
        upcoming = (frame.season == self.year) & (frame["round"] == race["round"])
        scores = title.driver_scores(frame[~upcoming], frame[upcoming])
        out = title.simulate(entries.points.to_numpy(), title.strengths(entries.driver_id.map(scores).to_numpy()),
                             entries.constructor_id.to_numpy(), [r["is_sprint"] and r["round"] not in sprints_run for r in remaining],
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

    def save_title(self, forecast: dict) -> None:
        """Keep the chances as they were after each round. Round 0 is the pre-season forecast and may
        change until round 1's weekend starts. Later rounds are written once."""
        rnd = self.done[-1] if self.done else 0
        old = self.stored(rnd, "title")
        if rnd == 0 and (not self.races or self.now >= freeze_time(self.races[0])):
            return
        if old and (rnd > 0 or {k: v for k, v in old.items() if k not in ("round", "mode", "created_at")} == forecast):
            return
        self._store(rnd, "title", {"round": rnd, "mode": "title", "created_at": self.now.isoformat(timespec="seconds"), **forecast})

    def title_history(self) -> dict:
        names = {r["round"]: r["name"] for r in self.races}
        rounds = [(rnd, self.stored(rnd, "title")) for rnd in (0, *self.done)]
        return {"season": self.year, "rounds": [
            {"round": rnd, "name": names.get(rnd, "Before the season"), "created_at": saved["created_at"],
             "drivers": {r["driver_id"]: r["chance"] for r in saved["drivers"]},
             "constructors": {r["constructor_id"]: r["chance"] for r in saved["constructors"]}}
            for rnd, saved in rounds if saved]}

    # ── model against qualifying, on this season's frozen podiums ───────────
    def podium_score(self, results: list[dict]) -> dict:
        rounds, missed = [], []
        for race in results:
            stored = self.stored(race["round"], "podium")
            if not stored:
                missed.append(race["round"])
                continue
            actual = [r["driver_id"] for r in race["podium"][:3]]
            entry = {"round": race["round"], "name": race["name"], "actual": actual}
            for name, chances in (("model", {r["driver_id"]: r for r in stored["rows"]}),
                                  ("baseline", {r["driver_id"]: r["baseline"] for r in stored["rows"]})):
                s = podium.score(stored[f"{name}_podium"], chances, actual)
                entry[name] = {"podium": stored[f"{name}_podium"], **s, "log_loss": round(s["log_loss"], 4)}
            rounds.append(entry)
        first = self.races[0]["name"].replace(" Grand Prix", "")
        message = (f"Starts at {first}" if not self.done else "No race has been scored yet" if not rounds
                   else f"After {len(rounds)} {'race' if len(rounds) == 1 else 'races'}")
        average = {name: {m: round(float(np.mean([r[name][m] for r in rounds])), 4) for m in backtest.METRICS}
                   for name in ("model", "baseline")} if rounds else None
        return {"season": self.year, "message": message, "races": len(rounds), "average": average, "rounds": rounds,
                "missed": missed}  # raced without a prediction made in time: not scored, never filled in

    # ── calendar ────────────────────────────────────────────────────────────
    def calendar(self) -> list[dict]:
        races = []
        for race in self.races:
            rnd, start, quali = race["round"], _time(race["race_start_utc"]), _time(race["quali_start_utc"])
            # what came out before qualifying and after it: the qualifying forecast and the podium, or 2026's two race orders
            pre, post = (self.stored(rnd, mode) for mode in (("qualifying", "podium") if self.modes == ("podium",) else MODES))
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
                "race_prediction": "podium" if self.modes == ("podium",) else "order",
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
        stored = next((s for s in (self.stored(rnd, mode) for mode in reversed(self.modes)) if s), None)
        predicted = [r["driver_id"] for r in stored["rows"][:3]] if stored else []
        return {"round": rnd, "predicted_top3": predicted, "actual_top3": actual,
                "hits": len(set(predicted) & set(actual)),
                "p1_correct": bool(predicted) and predicted[0] == actual[0],
                "has_result": True, "has_prediction": bool(predicted)}

    def profile(self, standing: dict, results: list[dict]) -> dict:
        rounds, errors = [], {mode: [] for mode in self.modes if mode in MODES}
        for race in results:
            mine = next((r for r in race["podium"] if r["driver_id"] == standing["driver_id"]), None)
            if not mine:
                continue
            finish, grid = mine["finish_position"], mine["grid_position"]
            item = {"round": race["round"], "race_name": race["name"], "finish_position": finish,
                    "grid_position": grid, "position_delta": grid - finish if grid and finish else None,
                    "points": mine["points"], "status": mine["status"]}
            if "podium" in self.modes:
                stored = self.stored(race["round"], "podium")
                row = next((r for r in stored["rows"] if r["driver_id"] == standing["driver_id"]), None) if stored else None
                item["podium_chance"] = round(sum(row[place] for place in podium.PLACES), 4) if row else None
            for mode in errors:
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
    def metrics(self, results: list[dict]) -> dict | None:
        """How the full race orders published in 2026 did."""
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
        if not rounds:
            return None
        overall = {mode: {k: round(float(np.mean([r[mode][k] for r in rounds])), 4)
                          for k in ("ndcg", "top3_hit", "mae", "alpha")} for mode in MODES}
        return {"season": self.year, "label": f"{self.year} predictions, frozen before each race", "rounds": rounds, "overall": overall}

    # ── build ───────────────────────────────────────────────────────────────
    def pages(self) -> tuple[list[dict], list[dict]]:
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
            stored = {mode: self.stored(rnd, mode) for mode in self.modes}
            for mode, payload in stored.items():
                if payload:
                    self.write(f"predictions/{rnd}/{mode}", payload)
            latest = next((stored[mode] for mode in reversed(self.modes) if stored[mode]), None)
            if latest:
                history += [{"round": rnd, "race_name": race["name"], "driver_id": r["driver_id"],
                             "constructor_id": r["constructor_id"], "type": latest["mode"], "predicted_pos": i,
                             "created_at": latest["created_at"]}
                            for i, r in enumerate(latest["rows"], 1)] if rnd in self.done else []
        self.write("predictions/history", history)

        accuracy = [self.accuracy(r, results) for r in self.done]
        accuracy = [a for a in accuracy if a["has_prediction"]]
        for item in accuracy:
            self.write(f"predictions/{item['round']}/accuracy", item)
        self.write("predictions/accuracy", accuracy)
        if "podium" in self.modes:
            self.write("podium-score", self.podium_score(results))
        else:
            metrics = self.metrics(results)
            if metrics:
                self.write("metrics", metrics)
        return drivers, constructors

    def build(self, check: dict | None = None, charts: dict | None = None) -> None:
        """`check` = backtest.check, `charts` = the exploratory chart data. Without them, the published copies are kept."""
        self.make_predictions()
        self.files: dict[str, str] = {}
        drivers, constructors = self.pages()
        forecast = self.title_forecast(drivers, constructors)
        self.save_title(forecast)
        self.write("title-forecast", forecast)
        self.write("title-history", self.title_history())
        published = self.existing()
        for name, payload in (("podium-check", check), ("eda", charts)):
            if payload is not None:
                self.write(name, payload)
            elif name in published:
                self.files[name] = published[name]
        upcoming = self.next_race()
        if upcoming:
            for mode in ("qualifying", "podium"):
                payload = self.stored(upcoming["round"], mode)
                if payload:
                    self.write(f"predictions/next/{mode}", payload)

        # past seasons live under api/<year>/ with the same layout
        past = schedule.archived_seasons(self.store.parent)
        for year in past:
            archive = Site(self.now, self.out, self.predictions, schedule.load_archive(year))
            archive.files = {}
            archive.pages()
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
