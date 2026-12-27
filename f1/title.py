"""Championship forecast: simulate every remaining race many times.

Each simulated race draws a finishing order from a form model's driver scores
plus random noise. A per-season shock on every team and driver
stands for form changing after today, which matters most early in the year.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
import xgboost as xgb

from f1 import model

RACE_POINTS, SPRINT_POINTS = model.RACE_POINTS, model.SPRINT_POINTS
SHARPNESS = 0.6    # weight of model score against race-day noise, fitted on 2022-2024
SEASON_SHOCK = 0.5  # size of the season-long shock, chosen on 2022-2024
SIMULATIONS = 20000
SEEDS = range(1, 21)  # driver scores are averaged over this many versions of the model
CLOSE_MARGIN = 0.10   # title chances this near each other are too close to name a favourite


def strengths(scores: np.ndarray) -> np.ndarray:
    scores = np.asarray(scores, dtype=float)
    return (scores - scores.mean()) / (scores.std() or 1.0)


def fit_sharpness(races: list[np.ndarray]) -> float:
    """Maximum-likelihood sharpness; each array holds strengths in finishing order."""
    def loss(beta: float) -> float:
        total = 0.0
        for s in races:
            x = beta * s
            total += float(np.sum(np.logaddexp.accumulate(x[::-1])[::-1] - x))
        return total
    grid = np.arange(0.1, 3.01, 0.05)
    return round(float(grid[np.argmin([loss(b) for b in grid])]), 2)


def simulate(points: np.ndarray, strength: np.ndarray, teams: np.ndarray, sprints: list[bool],
             shock: float = SEASON_SHOCK, sharpness: float = SHARPNESS,
             n: int = SIMULATIONS, seed: int = 7, team_points: dict | None = None) -> dict:
    """Title chances and points ranges.

    `sprints` has one entry per remaining race (True = sprint weekend).
    `team_points` = current constructor totals, if they differ from the drivers' sum.
    """
    rng = np.random.default_rng(seed)
    points, teams = np.asarray(points, dtype=float), np.asarray(teams)
    names, index = np.unique(teams, return_inverse=True)
    totals = np.tile(points, (n, 1))
    gained = np.zeros_like(totals)
    team_shock = rng.normal(0, shock, (n, len(names)))[:, index]
    driver_shock = rng.normal(0, shock / 2, (n, len(points)))
    base = sharpness * (np.asarray(strength) + team_shock + driver_shock)
    for has_sprint in sprints:
        for table in ([RACE_POINTS, SPRINT_POINTS] if has_sprint else [RACE_POINTS]):
            award = np.zeros(len(points))
            award[:len(table)] = table[:len(points)]
            order = np.argsort(-(base + rng.gumbel(size=base.shape)), axis=1)
            scored = np.empty_like(base)
            np.put_along_axis(scored, order, np.broadcast_to(award, base.shape), axis=1)
            gained += scored
    totals += gained
    start = np.array([(team_points or {}).get(t, points[teams == t].sum()) for t in names])
    team_totals = start + np.stack([gained[:, index == i].sum(axis=1) for i in range(len(names))], axis=1)

    def summary(table: np.ndarray) -> dict:
        # a hair of noise splits exact ties at random
        winners = np.argmax(table + rng.uniform(0, 1e-3, table.shape), axis=1)
        low, high = np.percentile(table, [10, 90], axis=0)
        return {"chance": np.bincount(winners, minlength=table.shape[1]) / n,
                "expected": table.mean(axis=0), "low": low, "high": high}
    return {"drivers": summary(totals), "team_names": names, "teams": summary(team_totals)}


def driver_scores(frame: pd.DataFrame, entries: pd.DataFrame) -> pd.Series:
    """Scores for a neutral circuit: no track history, no expected grid.

    One model's scores shift a little with its random seed, enough to swap two close
    title contenders, so the scores are averaged over SEEDS.
    """
    features = model.BASE_FEATURES
    neutral = entries.assign(circuit_affinity=np.nan).sort_values("driver_id")
    matrix = xgb.DMatrix(neutral[features])
    scores = [model.train(frame, features, seed=seed).predict(matrix) for seed in SEEDS]
    return pd.Series(np.mean(scores, axis=0, dtype=float), index=neutral.driver_id.to_numpy(), name="score")


def preseason_record(table: pd.DataFrame) -> dict:
    """How often the likeliest champion before a season started went on to win. `table` is what `backtest` returns."""
    before = table[table.after == 0]
    won = int(sum(r.favourites[0][0] == r.champion for r in before.itertuples()))
    return {"seasons": sorted(int(s) for s in before.season.unique()), "titles": len(before), "favourite_won": won, "favourite_missed": len(before) - won}


def verdict(chances: dict[str, float]) -> dict:
    """The favourite, or the top two when they are within CLOSE_MARGIN of each other."""
    top = sorted(chances, key=lambda name: (-chances[name], name))[:2]
    close = len(top) == 2 and round(chances[top[0]] - chances[top[1]], 4) <= CLOSE_MARGIN
    return {"too_close": close, "leaders": top if close else top[:1]}


def backtest(frame: pd.DataFrame, shock: float, sharpness: float, seasons: list[int],
             scores: dict | None = None, results: pd.DataFrame | None = None) -> pd.DataFrame:
    """Forecast past titles from several points in each season, on official points (Grand Prix plus sprint)."""
    scores = {} if scores is None else scores
    official = (results if results is not None else frame)
    official = official[official.session.isin(["R", "S"])] if "session" in official else official
    rows = []
    for season in seasons:
        year = frame[frame.season == season]
        points = official[official.season == season]
        sprint_rounds = set(points[points.session == "S"]["round"]) if "session" in points else set()
        rounds = sorted(year["round"].unique())
        for share in (0.0, 0.25, 0.5, 0.75):
            done = rounds[:int(len(rounds) * share)]
            upcoming = rounds[len(done)]
            entries = year[year["round"] == upcoming].reset_index(drop=True)
            key = (season, upcoming)
            if key not in scores:
                scores[key] = driver_scores(model.before(frame, season, upcoming), entries)
            so_far = points[points["round"].isin(done)]
            now = so_far.groupby("driver_id").points.sum()
            result = simulate(entries.driver_id.map(now).fillna(0).to_numpy(),
                              strengths(entries.driver_id.map(scores[key]).to_numpy()),
                              entries.constructor_id.to_numpy(), [r in sprint_rounds for r in rounds[len(done):]],
                              shock, sharpness, n=5000,
                              team_points=so_far.groupby("constructor_id").points.sum().to_dict())
            for kind, ids, part in (("driver", entries.driver_id.to_numpy(), result["drivers"]),
                                    ("constructor", result["team_names"], result["teams"])):
                champion = points.groupby(f"{kind}_id").points.sum().idxmax()
                chance = dict(zip(ids, part["chance"]))
                current = so_far.groupby(f"{kind}_id").points.sum()
                rows.append({"season": season, "after": len(done), "of": len(rounds), "title": kind,
                             "champion": champion, "chance_given": round(float(chance.get(champion, 0)), 3),
                             "favourites": [(name, round(float(chance[name]), 3)) for name in verdict(chance)["leaders"]],
                             "leader": current.idxmax() if len(current) else None})
    return pd.DataFrame(rows)
