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
# earlier seasons (the ones the settings were compared on) and later ones, shown apart as well as together
PERIODS = (tuple(s for s in SEASONS if s in podium.SETTINGS_CHOSEN_ON), tuple(s for s in SEASONS if s not in podium.SETTINGS_CHOSEN_ON))
SMALL_INPUTS = ("quali_position", "driver_points_form")  # a smaller model, for this check only: it is never used live


def score(order: list[str], finish: dict[str, float]) -> dict:
    """order = drivers best-first; finish = actual finishing positions."""
    order = [d for d in order if d in finish]
    ranked = sorted(finish, key=finish.get)
    actual_rank = {d: i + 1 for i, d in enumerate(ranked)}
    return {
        "top3_hit": len(set(order[:3]) & set(ranked[:3])) / 3,
        "p1_hit": float(order[0] == ranked[0]),
        "mae": float(np.mean([abs(i + 1 - actual_rank[d]) for i, d in enumerate(order)])),
    }


def variants() -> dict[str, tuple[str, ...]]:
    """The model, the baseline, the smaller model, and the model without each input in turn."""
    every = tuple(podium.INPUTS)
    return {"model": every, "baseline": podium.BASELINE_INPUTS, "small": SMALL_INPUTS,
            **{f"without {name}": tuple(i for i in every if i != name) for name in every}}


def race_scores(frame: pd.DataFrame) -> tuple[dict[str, np.ndarray], np.ndarray]:
    """One row per race and one column per metric for every variant, and each race's season. `frame` is build_features + add_expected_quali."""
    out, seasons = {name: [] for name in variants()}, []
    for (season, rnd), race in frame.groupby(["season", "round"], sort=True):
        if season not in SEASONS:
            continue
        seasons.append(season)
        past = model.before(frame, season, rnd)
        actual = race.sort_values("finish").driver_id.tolist()[:3]
        for name, inputs in variants().items():
            s = podium.score_prediction(podium.predict(podium.fit(past, inputs), race), actual)
            out[name].append([s[m] for m in METRICS])
    return {name: np.array(rows, dtype=float) for name, rows in out.items()}, np.array(seasons)


def _summary(values: np.ndarray, chance: bool = False) -> dict:
    """Averages per race, with 95% ranges from resampling whole races."""
    n = len(values)
    pick = np.random.default_rng(7).integers(0, n, (RESAMPLES, n))
    low, high = np.percentile(values[pick].mean(axis=1), [2.5, 97.5], axis=0)
    out = {m: {"value": round(float(values[:, i].mean()), 4), "low": round(float(low[i]), 4), "high": round(float(high[i]), 4)}
           for i, m in enumerate(METRICS)}
    if chance:  # log loss in plain words: the typical (geometric mean) chance given to who really finished in each podium place
        out["typical_chance"] = round(float(np.exp(-values[:, METRICS.index("log_loss")].mean())), 4)
    return out


def compare(scores: dict[str, np.ndarray], keep: np.ndarray) -> dict:
    """The three models on the same races, so the differences from the baseline are paired."""
    part = {name: scores[name][keep] for name in ("model", "small", "baseline")}
    return {"races": int(keep.sum()), **{name: _summary(values, chance=True) for name, values in part.items()},
            "difference": _summary(part["model"] - part["baseline"]), "small_difference": _summary(part["small"] - part["baseline"])}


def summarise(scores: dict[str, np.ndarray], seasons: np.ndarray) -> dict:
    return {"seasons": list(SEASONS), "settings_chosen_on": list(podium.SETTINGS_CHOSEN_ON),
            **compare(scores, np.ones(len(seasons), dtype=bool)),
            "periods": [{"seasons": list(p), **compare(scores, np.isin(seasons, p))} for p in PERIODS if np.isin(seasons, p).any()],
            "small_inputs": [podium.INPUTS[i] for i in SMALL_INPUTS],
            "without": [{"input": name, "label": label, **_summary(scores[f"without {name}"] - scores["model"])}
                        for name, label in podium.INPUTS.items()]}


def _side(x: dict) -> int:
    """1 or -1 when the 95% range leaves out zero, else 0."""
    return 1 if x["low"] > 0 else -1 if x["high"] < 0 else 0


def _listed(words: list[str]) -> str:
    return words[0] if len(words) == 1 else f"{', '.join(words[:-1])} and {words[-1]}"


def answer(summary: dict) -> dict:
    """The main question in plain words. The site, the README and the report all use this text, so it changes with the numbers."""
    diff = summary["difference"]
    chances, named = -_side(diff["log_loss"]), _side(diff["drivers"])  # 1 = the model is clearly better
    better = {1: "its chances for each podium place are better", 0: "its chances for each podium place are not clearly better",
              -1: "its chances for each podium place are worse"}[chances]
    names = {1: "it names more of the podium drivers", 0: "it does not clearly name more of the podium drivers", -1: "it names fewer of the podium drivers"}[named]
    short = {2: "Yes", 1: "Partly", 0: "Not clearly"}.get(chances + named, "No") if min(chances, named) >= 0 else "No"
    sentence = f"{short}: on past races {better}{' and' if (chances > 0) == (named > 0) else ', but'} {names}."

    pct = lambda name: f"{summary[name]['typical_chance']:.0%}"
    gap = lambda x: f"{x['value']:+.2f} (95% range {x['low']:+.2f} to {x['high']:+.2f})"
    points = [f"Chances: the driver who really finished in each podium place was typically given a {pct('model')} chance by the model and "
              f"{pct('baseline')} from qualifying position alone. " + {1: "That gain is clear.", 0: "That difference could be luck.", -1: "The model is clearly worse."}[chances],
              f"Podium drivers named: {summary['model']['drivers']['value']:.2f} of 3 per race for the model, {summary['baseline']['drivers']['value']:.2f} for the top three "
              f"qualifiers. The difference is {gap(diff['drivers'])}" + (", so it could be luck." if named == 0 else ".")]
    if len(summary["periods"]) == 2:
        early, late = summary["periods"]
        label = lambda p: f"{p['seasons'][0]}-{p['seasons'][-1]}"
        gains = [-p["difference"]["log_loss"]["value"] for p in (early, late)]
        size = "smaller" if gains[1] < gains[0] else "larger"
        note = "" if _side(late["difference"]["log_loss"]) == -1 else f" On {label(late)} alone it is not clear."
        points.append(f"Recent seasons: the gain in the chances is {size} in {label(late)} ({gains[1]:.2f} in log loss) than in {label(early)} ({gains[0]:.2f}).{note} "
                      f"In podium drivers named it is {late['difference']['drivers']['value']:+.2f} against {early['difference']['drivers']['value']:+.2f} per race"
                      + (", and neither is clear." if not any(_side(p["difference"]["drivers"]) for p in (early, late)) else "."))
    idle = [r["label"].lower() for r in summary["without"] if r["log_loss"]["low"] <= 0]
    points.append(f"Inputs: {_listed(idle)} {'adds' if len(idle) == 1 else 'add'} nothing measurable once the other inputs are known." if idle
                  else "Inputs: every input makes a measurable difference.")
    small, full = (summary[name]["log_loss"]["value"] for name in ("small", "model"))
    points.append(f"Smaller model: with only {_listed([x.lower() for x in summary['small_inputs']])}, log loss is {small:.2f}, against {full:.2f} for the full model (lower is better).")
    return {"sentence": sentence, "points": points}


def closer(ours: dict, simple: dict) -> str:
    """Which podium was closer to the result: more podium drivers named, then more in the exact place."""
    a, b = ((s["drivers"], s["exact"]) for s in (ours, simple))
    return "model" if a > b else "qualifying" if b > a else "level"


def check(frame: pd.DataFrame) -> dict:
    summary = summarise(*race_scores(frame))
    return {**summary, "answer": answer(summary)}
