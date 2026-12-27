"""Leak-free features and the ranking model.

Every feature for race (season, round) is computed only from races that happened
before it, across season boundaries, so round 1 of a new season can be predicted.

The chain: predict qualifying -> predict the race from the expected grid -> once
qualifying has happened, measure the surprise and predict the race again.
"""
from __future__ import annotations

from collections import defaultdict

import numpy as np
import pandas as pd
import xgboost as xgb

BASE_FEATURES = ["driver_form", "driver_points_form", "team_form", "team_points_form",
                 "circuit_affinity", "quali_form", "experience"]
QUALI_FEATURES = ["quali_position", "quali_gap"]
# stage 1: predicts the qualifying order
Q_FEATURES = ["driver_quali_form", "team_quali_form", "circuit_quali_affinity", "quali_form",
              "driver_points_form", "team_points_form", "experience"]
# stage 2: race order from the predicted grid; stage 3: race order from the real one
PRE_FEATURES = BASE_FEATURES + ["expected_quali"]
POST_FEATURES = PRE_FEATURES + QUALI_FEATURES + ["quali_surprise"]
PARAMS = {"max_depth": 3, "eta": 0.05, "subsample": 0.9, "lambda": 2.0, "min_child_weight": 3,
          "seed": 7, "nthread": 2}
ROUNDS = 150
OBJECTIVE = "rank:ndcg"
HALFLIFE = 5  # races
WINDOW = 20
WARMUP = 10  # races of history before the first qualifying prediction
RACE_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]   # today's tables, used for every season
SPRINT_POINTS = [8, 7, 6, 5, 4, 3, 2, 1]


def form_points(finish) -> float:
    """Points a finishing position earns under today's race table. Used for form, so the old
    fastest-lap point and earlier scoring rules don't make seasons look different."""
    if finish is None or pd.isna(finish):
        return np.nan
    position = int(finish)
    return float(RACE_POINTS[position - 1]) if 1 <= position <= len(RACE_POINTS) else 0.0


def _ewm(values: list[float], halflife: float = HALFLIFE) -> float:
    values = [v for v in values[-WINDOW:] if not np.isnan(v)]
    if not values:
        return np.nan
    weights = 0.5 ** (np.arange(len(values))[::-1] / halflife)
    return float(np.dot(weights, values) / weights.sum())


def _first_number(*values) -> float:
    return next((float(v) for v in values if v is not None and pd.notna(v)), np.nan)


def build_features(results: pd.DataFrame, upcoming: pd.DataFrame | None = None) -> pd.DataFrame:
    """Feature rows for every race entry, plus rows for an `upcoming` race.

    `upcoming` needs season, round, circuit_id, driver_id, constructor_id and may
    carry quali_pos and quali_gap (after qualifying). It must be later than all results.

    The race models see `quali_position`, never the official grid: penalties are only
    applied to the grid later, so a live prediction could not know them.
    """
    races = results[results.session == "R"]
    if "quali_pos" not in races:
        races = races.assign(quali_pos=np.nan)
    if upcoming is not None:
        races = pd.concat([races, upcoming], ignore_index=True)
    # results are stored in finishing order, so a stable sort would break ties by the result itself
    races = races.sort_values(["season", "round", "driver_id"], kind="stable", ignore_index=True)
    drivers = defaultdict(lambda: {"finish": [], "points": [], "gap": [], "quali": [], "circuit": defaultdict(list),
                                   "circuit_quali": defaultdict(list)})
    teams = defaultdict(lambda: {"finish": [], "points": [], "quali": []})
    rows = []
    for _, race in races.groupby(["season", "round"], sort=True):
        for entry in race.to_dict("records"):
            d, t = drivers[entry["driver_id"]], teams[entry["constructor_id"]]
            seen = d["circuit"][entry["circuit_id"]]
            seen_quali = d["circuit_quali"][entry["circuit_id"]]
            rows.append({
                **entry,
                "driver_form": _ewm(d["finish"]),
                "driver_points_form": _ewm(d["points"]),
                "team_form": _ewm(t["finish"]),
                "team_points_form": _ewm(t["points"]),
                "circuit_affinity": float(np.mean(seen)) if seen else np.nan,
                "quali_form": _ewm(d["gap"]),
                "experience": min(len(d["finish"]), 100),
                "driver_quali_form": _ewm(d["quali"]),
                "team_quali_form": _ewm(t["quali"]),
                "circuit_quali_affinity": float(np.mean(seen_quali)) if seen_quali else np.nan,
                # official qualifying position when known, otherwise the starting grid
                "quali_position": _first_number(entry.get("quali_pos"), entry.get("grid")),
            })
        # history is updated only after the whole race has been featurised
        for team_id, group in race.groupby("constructor_id"):
            if group.finish.notna().any():
                teams[team_id]["finish"].append(float(group.finish.mean()))
                teams[team_id]["points"].append(float(np.nanmean([form_points(f) for f in group.finish])))
                positions = [_first_number(q, g) for q, g in zip(group.quali_pos, group.grid)]
                teams[team_id]["quali"].append(float(np.nanmean(positions)) if not np.all(np.isnan(positions)) else np.nan)
        for entry in race.to_dict("records"):
            if pd.isna(entry.get("finish")):
                continue
            d = drivers[entry["driver_id"]]
            usual = _ewm(d["finish"])
            if not np.isnan(usual):  # positive = better than this driver's usual at this track
                d["circuit"][entry["circuit_id"]].append(usual - entry["finish"])
            position, usual_quali = _first_number(entry.get("quali_pos"), entry.get("grid")), _ewm(d["quali"])
            if not np.isnan(usual_quali) and not np.isnan(position):
                d["circuit_quali"][entry["circuit_id"]].append(usual_quali - position)
            d["quali"].append(position)
            d["finish"].append(float(entry["finish"]))
            d["points"].append(form_points(entry["finish"]))
            gap = entry.get("quali_gap")
            d["gap"].append(float(gap) if pd.notna(gap) else np.nan)
    frame = pd.DataFrame(rows)
    for column in QUALI_FEATURES:
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
    return frame


def before(frame: pd.DataFrame, season: int, rnd: int) -> pd.DataFrame:
    return frame[(frame.season < season) | ((frame.season == season) & (frame["round"] < rnd))]


def add_expected_quali(frame: pd.DataFrame) -> pd.DataFrame:
    """Stage 1 for every race: the qualifying order predicted from earlier races only.

    `quali_surprise` = predicted minus actual position (positive = qualified better
    than expected). Because each prediction is out of sample, stage 2 can train on it.
    """
    frame = frame.copy()
    frame["expected_quali"] = np.nan
    for i, ((season, rnd), race) in enumerate(frame.groupby(["season", "round"], sort=True)):
        if i < WARMUP:
            continue
        booster = train(before(frame, season, rnd), Q_FEATURES, target="quali_position")
        order = predict(booster, race, Q_FEATURES).driver_id
        ranks = {driver: position for position, driver in enumerate(order, 1)}
        frame.loc[race.index, "expected_quali"] = race.driver_id.map(ranks).astype(float)
    frame["quali_surprise"] = frame.expected_quali - frame.quali_position
    return frame


def train(frame: pd.DataFrame, features: list[str], objective: str = OBJECTIVE,
          target: str = "finish", seed: int = PARAMS["seed"]) -> xgb.Booster:
    # driver_id too: which rows a tree samples depends on their order
    frame = frame.dropna(subset=[target]).sort_values(["season", "round", "driver_id"], kind="stable")
    groups = frame.groupby(["season", "round"], sort=True).size().to_numpy()
    relevance = frame.groupby(["season", "round"])[target].transform("max") - frame[target]
    matrix = xgb.DMatrix(frame[features], label=relevance.astype(int))
    matrix.set_group(groups)
    # newer seasons count for more; one weight per race
    ages = frame.season.max() - frame.groupby(["season", "round"]).season.first()
    matrix.set_weight((0.85 ** ages).to_numpy())
    params = {**PARAMS, "objective": objective, "seed": seed}
    if objective == "rank:ndcg":
        params["ndcg_exp_gain"] = False
    return xgb.train(params, matrix, num_boost_round=ROUNDS)


def predict(booster: xgb.Booster, rows: pd.DataFrame, features: list[str]) -> pd.DataFrame:
    """Rows sorted best-first with `score` and a `rationale` from per-feature SHAP values."""
    matrix = xgb.DMatrix(rows[features])
    contributions = booster.predict(matrix, pred_contribs=True)[:, :-1]
    # explain each driver relative to the field, not to an arbitrary model baseline
    contributions = contributions - contributions.mean(axis=0)
    out = rows.copy()
    out["score"] = booster.predict(matrix)
    out["rationale"] = [
        "; ".join(f"{features[i]}:{c[i]:+.2f}" for i in np.argsort(-np.abs(c))[:3])
        for c in contributions
    ]
    return out.sort_values("score", ascending=False, kind="stable").reset_index(drop=True)


def quali_weight(booster: xgb.Booster) -> float:
    """Share of the model's total split gain that comes from qualifying features."""
    gain = booster.get_score(importance_type="total_gain")
    total = sum(gain.values())
    return round(sum(gain.get(f, 0.0) for f in QUALI_FEATURES + ["quali_surprise"]) / total, 3) if total else 0.0
