"""Leak-free features and the ranking model.

Every feature for race (season, round) is computed only from races that happened
before it, across season boundaries, so round 1 of a new season can be predicted.
"""
from __future__ import annotations

from collections import defaultdict

import numpy as np
import pandas as pd
import xgboost as xgb

PRE_FEATURES = ["driver_form", "driver_points_form", "team_form", "team_points_form",
                "circuit_affinity", "quali_form", "experience"]
QUALI_FEATURES = ["grid", "quali_gap"]
POST_FEATURES = PRE_FEATURES + QUALI_FEATURES
PARAMS = {"max_depth": 3, "eta": 0.05, "subsample": 0.9, "lambda": 2.0, "min_child_weight": 3,
          "seed": 7, "nthread": 2}
ROUNDS = 150
OBJECTIVE = "rank:ndcg"
HALFLIFE = 5  # races
WINDOW = 20


def _ewm(values: list[float], halflife: float = HALFLIFE) -> float:
    values = [v for v in values[-WINDOW:] if not np.isnan(v)]
    if not values:
        return np.nan
    weights = 0.5 ** (np.arange(len(values))[::-1] / halflife)
    return float(np.dot(weights, values) / weights.sum())


def build_features(results: pd.DataFrame, upcoming: pd.DataFrame | None = None) -> pd.DataFrame:
    """Feature rows for every race entry, plus rows for an `upcoming` race.

    `upcoming` needs season, round, circuit_id, driver_id, constructor_id and may
    carry grid and quali_gap (after qualifying). It must be later than all results.
    """
    races = results[results.session == "R"]
    if upcoming is not None:
        races = pd.concat([races, upcoming], ignore_index=True)
    drivers = defaultdict(lambda: {"finish": [], "points": [], "gap": [], "circuit": defaultdict(list)})
    teams = defaultdict(lambda: {"finish": [], "points": []})
    rows = []
    for _, race in races.groupby(["season", "round"], sort=True):
        for entry in race.to_dict("records"):
            d, t = drivers[entry["driver_id"]], teams[entry["constructor_id"]]
            seen = d["circuit"][entry["circuit_id"]]
            rows.append({
                **entry,
                "driver_form": _ewm(d["finish"]),
                "driver_points_form": _ewm(d["points"]),
                "team_form": _ewm(t["finish"]),
                "team_points_form": _ewm(t["points"]),
                "circuit_affinity": float(np.mean(seen)) if seen else np.nan,
                "quali_form": _ewm(d["gap"]),
                "experience": min(len(d["finish"]), 100),
            })
        # history is updated only after the whole race has been featurised
        for team_id, group in race.groupby("constructor_id"):
            if group.finish.notna().any():
                teams[team_id]["finish"].append(float(group.finish.mean()))
                teams[team_id]["points"].append(float(group.points.mean()))
        for entry in race.to_dict("records"):
            if pd.isna(entry.get("finish")):
                continue
            d = drivers[entry["driver_id"]]
            usual = _ewm(d["finish"])
            if not np.isnan(usual):  # positive = better than this driver's usual at this track
                d["circuit"][entry["circuit_id"]].append(usual - entry["finish"])
            d["finish"].append(float(entry["finish"]))
            d["points"].append(float(entry["points"]))
            gap = entry.get("quali_gap")
            d["gap"].append(float(gap) if pd.notna(gap) else np.nan)
    frame = pd.DataFrame(rows)
    for column in QUALI_FEATURES:
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
    return frame


def train(frame: pd.DataFrame, features: list[str], objective: str = OBJECTIVE) -> xgb.Booster:
    frame = frame.dropna(subset=["finish"]).sort_values(["season", "round"])
    groups = frame.groupby(["season", "round"], sort=True).size().to_numpy()
    relevance = frame.groupby(["season", "round"]).finish.transform("max") - frame.finish
    matrix = xgb.DMatrix(frame[features], label=relevance.astype(int))
    matrix.set_group(groups)
    # newer seasons count for more; one weight per race
    ages = frame.season.max() - frame.groupby(["season", "round"]).season.first()
    matrix.set_weight((0.85 ** ages).to_numpy())
    params = {**PARAMS, "objective": objective}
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
    return round(sum(gain.get(f, 0.0) for f in QUALI_FEATURES) / total, 3) if total else 0.0
