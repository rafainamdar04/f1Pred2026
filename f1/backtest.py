"""Background check of the podium model on past seasons, and the scoring of a predicted order.

Each race is predicted by models fitted only on earlier races. Only the averages are kept:
these were not predictions published before the races, so no single race is reported.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from f1 import model, podium

SEASONS = range(2022, 2027)
METRICS = ("drivers", "exact", "log_loss")
RESAMPLES = 5000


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


def variants() -> dict[str, tuple[str, ...]]:
    """The model, the baseline, and the model without each input in turn."""
    every = tuple(podium.INPUTS)
    return {"model": every, "baseline": podium.BASELINE_INPUTS,
            **{f"without {name}": tuple(i for i in every if i != name) for name in every}}


def race_scores(frame: pd.DataFrame) -> dict[str, np.ndarray]:
    """One row per race and one column per metric, for every variant. `frame` is build_features + add_expected_quali."""
    out = {name: [] for name in variants()}
    for (season, rnd), race in frame.groupby(["season", "round"], sort=True):
        if season not in SEASONS:
            continue
        past = model.before(frame, season, rnd)
        actual = race.sort_values("finish").driver_id.tolist()[:3]
        for name, inputs in variants().items():
            s = podium.score_prediction(podium.predict(podium.fit(past, inputs), race), actual)
            out[name].append([s[m] for m in METRICS])
    return {name: np.array(rows, dtype=float) for name, rows in out.items()}


def summarise(scores: dict[str, np.ndarray]) -> dict:
    """Averages per race, with 95% ranges from resampling whole races."""
    n = len(scores["model"])
    pick = np.random.default_rng(7).integers(0, n, (RESAMPLES, n))

    def summary(values: np.ndarray) -> dict:
        low, high = np.percentile(values[pick].mean(axis=1), [2.5, 97.5], axis=0)
        return {m: {"value": round(float(values[:, i].mean()), 4), "low": round(float(low[i]), 4), "high": round(float(high[i]), 4)}
                for i, m in enumerate(METRICS)}
    return {"seasons": list(SEASONS), "races": n, "settings_chosen_on": list(podium.SETTINGS_CHOSEN_ON),
            "model": summary(scores["model"]), "baseline": summary(scores["baseline"]),
            "difference": summary(scores["model"] - scores["baseline"]),  # same races, so the comparison is paired
            "without": [{"input": name, "label": label, **summary(scores[f"without {name}"] - scores["model"])}
                        for name, label in podium.INPUTS.items()]}


def check(frame: pd.DataFrame) -> dict:
    return summarise(race_scores(frame))
