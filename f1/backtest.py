"""Walk-forward backtest: each race is predicted by a model trained only on earlier races."""
from __future__ import annotations

import numpy as np
import pandas as pd

from f1 import model

FIRST_TEST_SEASON = 2022
HELD_OUT_FROM = 2025  # model settings are compared on earlier seasons only


def score(order: list[str], finish: dict[str, float]) -> dict:
    """order = drivers best-first; finish = actual finishing positions."""
    order = [d for d in order if d in finish]
    ranked = sorted(finish, key=finish.get)
    n = len(ranked)
    gain = {d: n - 1 - i for i, d in enumerate(ranked)}
    discount = 1 / np.log2(np.arange(2, 12))
    dcg = sum(gain[d] * w for d, w in zip(order, discount))
    ideal = sum(gain[d] * w for d, w in zip(ranked, discount))
    actual_rank = {d: i + 1 for i, d in enumerate(ranked)}
    return {
        "ndcg": float(dcg / ideal),
        "top3_hit": len(set(order[:3]) & set(ranked[:3])) / 3,
        "p1_hit": float(order[0] == ranked[0]),
        "mae": float(np.mean([abs(i + 1 - actual_rank[d]) for i, d in enumerate(order)])),
    }


def baseline_order(race: pd.DataFrame, column: str, ascending: bool) -> list[str]:
    return race.sort_values(column, ascending=ascending, na_position="last", kind="stable").driver_id.tolist()


def walk_forward(results: pd.DataFrame, objective: str = model.OBJECTIVE) -> pd.DataFrame:
    frame = model.add_expected_quali(model.build_features(results))
    out = []
    for (season, rnd), race in frame.groupby(["season", "round"], sort=True):
        if season < FIRST_TEST_SEASON:
            continue
        past = frame[(frame.season < season) | ((frame.season == season) & (frame["round"] < rnd))]
        if past.empty:
            continue
        finish = dict(zip(race.driver_id, race.finish))
        orders = {
            "prequali": model.predict(model.train(past, model.PRE_FEATURES, objective), race,
                                      model.PRE_FEATURES).driver_id.tolist(),
            "form_baseline": baseline_order(race, "driver_points_form", ascending=False),
        }
        booster = model.train(past, model.POST_FEATURES, objective)
        orders["postquali"] = model.predict(booster, race, model.POST_FEATURES).driver_id.tolist()
        orders["quali_order_baseline"] = baseline_order(race, "quali_position", ascending=True)  # known before the race
        orders["grid_baseline"] = baseline_order(race, "grid", ascending=True)  # includes penalties a live prediction can't know
        quali = race.dropna(subset=["quali_position"])
        if len(quali) >= 10 and quali.expected_quali.notna().any():
            actual = dict(zip(quali.driver_id, quali.quali_position))
            for name, column in (("qualifying", "expected_quali"), ("quali_form_baseline", "driver_quali_form")):
                out.append({"season": int(season), "round": int(rnd), "model": name, "quali_weight": 0.0,
                            **score(baseline_order(race, column, ascending=True), actual)})
        for name, order in orders.items():
            out.append({"season": int(season), "round": int(rnd), "model": name,
                        "quali_weight": model.quali_weight(booster), **score(order, finish)})
    return pd.DataFrame(out)


def summarise(scores: pd.DataFrame) -> dict:
    metrics = ["top3_hit", "p1_hit", "ndcg", "mae"]
    held = scores[scores.season >= HELD_OUT_FROM]
    tune = scores[scores.season < HELD_OUT_FROM]
    pack = lambda f: {m: {k: round(float(v), 3) for k, v in g[metrics].mean().items()}
                      for m, g in f.groupby("model")}
    races = lambda f: int(f[["season", "round"]].drop_duplicates().shape[0])
    years = lambda f: sorted(int(y) for y in f.season.unique())
    return {
        "held_out_seasons": f"{HELD_OUT_FROM} onwards", "held_out_years": years(held), "held_out_races": races(held),
        "held_out_quali_races": races(held[held.model == "qualifying"]), "held_out": pack(held),
        "tuning_years": years(tune), "tuning_races": races(tune),
        "tuning_quali_races": races(tune[tune.model == "qualifying"]), "tuning": pack(tune),
    }
