"""The race prediction: every driver's chance of finishing 1st, 2nd and 3rd, made after qualifying.

A Plackett-Luce model gives each driver a strength from five inputs. The winner is drawn with
probability proportional to exp(strength), second place the same way from the drivers left, then
third. It is fitted on the top three finishers of every earlier race, with a small penalty that
keeps the weights moderate. The baseline is the same model with only the qualifying position.

Inputs and settings are fixed for the season. Only the training data grows.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

INPUTS = {"quali_position": "Qualifying position", "quali_gap": "Gap to pole", "driver_points_form": "Driver form",
          "team_points_form": "Team form", "quali_surprise": "Qualifying surprise"}
BASELINE_INPUTS = ("quali_position",)
LOGGED = {"quali_position": np.log, "quali_gap": np.log1p}  # the first places and tenths matter most
PENALTY = 1.0             # on standardised inputs
SETTINGS_CHOSEN_ON = (2022, 2023, 2024)  # seasons on which the shape of the inputs and the penalty were compared
PLACES = ("first", "second", "third")
LEAST = 1e-4              # chance used in the log loss for a podium driver who had no prediction


@dataclass
class PodiumModel:
    inputs: tuple[str, ...]
    fill: np.ndarray      # median of each input in the training races, for drivers or teams without history
    mean: np.ndarray
    spread: np.ndarray
    weights: np.ndarray
    races: int

    def strengths(self, field: pd.DataFrame) -> np.ndarray:
        return (_filled(_columns(field, self.inputs), self.fill) - self.mean) / self.spread @ self.weights


def _columns(frame: pd.DataFrame, inputs: tuple[str, ...]) -> np.ndarray:
    columns = []
    for name in inputs:
        values = pd.to_numeric(frame[name], errors="coerce").to_numpy(float)
        if name in LOGGED:
            values = LOGGED[name](np.maximum(values, 1.0 if name == "quali_position" else 0.0))
        columns.append(values)
    return np.column_stack(columns)


def _filled(values: np.ndarray, fill: np.ndarray) -> np.ndarray:
    return np.where(np.isnan(values), fill, values)


def fit(past: pd.DataFrame, inputs: tuple[str, ...] = tuple(INPUTS), penalty: float = PENALTY) -> PodiumModel:
    """Fit on finished races. Filling and scaling come from these races too, never from the race predicted."""
    past = past[past.finish.notna()].sort_values(["season", "round", "driver_id"], kind="stable")
    raw = _columns(past, inputs)
    fill = np.array([np.nanmedian(c) if (~np.isnan(c)).any() else 0.0 for c in raw.T])
    x = _filled(raw, fill)
    mean, spread = x.mean(axis=0), x.std(axis=0)
    spread = np.where(spread > 0, spread, 1.0)
    x = (x - mean) / spread

    # one row per race, padded to the largest field
    race, _ = pd.factorize(past.season * 100 + past["round"])
    slot = past.groupby(race).cumcount().to_numpy()
    n = race.max() + 1
    table = np.zeros((n, slot.max() + 1, len(inputs)))
    entered = np.zeros(table.shape[:2], dtype=bool)
    table[race, slot], entered[race, slot] = x, True
    finish = np.full(entered.shape, np.inf)
    finish[race, slot] = past.finish.to_numpy(float)
    top = np.argsort(finish, axis=1, kind="stable")[:, :3]
    each = np.arange(n)

    weights = np.zeros(len(inputs))
    for _ in range(50):  # Newton's method; the penalised likelihood has a single peak
        s = table @ weights
        slope, bend, left = -penalty * weights, penalty * np.eye(len(inputs)), entered.copy()
        for place in range(3):
            top_s = np.where(left, s, -np.inf).max(axis=1, keepdims=True)
            p = np.where(left, np.exp(np.minimum(s - top_s, 0)), 0)
            p /= p.sum(axis=1, keepdims=True)
            average = np.einsum("rd,rdk->rk", p, table)
            chosen = top[:, place]
            slope = slope + (table[each, chosen] - average).sum(axis=0)
            bend = bend + np.einsum("rd,rdi,rdj->ij", p, table, table) - average.T @ average
            left[each, chosen] = False
        step = np.linalg.solve(bend, slope)
        weights = weights + step
        if np.abs(step).max() < 1e-8:
            break
    return PodiumModel(tuple(inputs), fill, mean, spread, weights, int(n))


def place_chances(strengths: np.ndarray) -> np.ndarray:
    """Exact chance of 1st, 2nd and 3rd for each driver: one row per driver, each column sums to 1."""
    p = np.exp(strengths - strengths.max())
    p = p / p.sum()
    # everything is added up over the drivers still in play, never "1 minus": that loses all digits behind a big favourite
    other = 1.0 - np.eye(len(p))
    after_one = other @ p                                       # what is left once i has won
    after_two = np.einsum("ik,jk,k->ij", other, other, p)       # once i and j are gone
    first_two = other * p[:, None] * p[None, :] / after_one[:, None]  # [i, j] = i wins and j is second
    third = p * np.einsum("ki,ij,kj->k", other, first_two / after_two, other)
    return np.column_stack([p, first_two.sum(axis=0), third])


def predict(model: PodiumModel, field: pd.DataFrame) -> pd.DataFrame:
    """The field, strongest first, with `first`, `second`, `third`. The top three rows are the likeliest podium."""
    field = field.sort_values("driver_id")
    strengths = model.strengths(field)
    out = field.assign(strength=strengths, **dict(zip(PLACES, place_chances(strengths).T)))
    return out.sort_values("strength", ascending=False, kind="stable").reset_index(drop=True)


def score(podium: list[str], chances: dict[str, dict], actual: list[str]) -> dict:
    """One race: podium drivers correct, exact positions correct, and log loss averaged over the three places."""
    given = [max(chances.get(driver, {}).get(place, 0.0), LEAST) for driver, place in zip(actual, PLACES)]
    return {"drivers": len(set(podium) & set(actual)), "exact": sum(a == b for a, b in zip(podium, actual)),
            "log_loss": float(-np.mean(np.log(given)))}


def score_prediction(ranked: pd.DataFrame, actual: list[str]) -> dict:
    return score(ranked.driver_id.tolist()[:3], ranked.set_index("driver_id")[list(PLACES)].to_dict("index"), actual)
