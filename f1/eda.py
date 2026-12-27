"""Exploratory charts on 2021-2026, written to frontend/public/api/eda.json.

The hourly GitHub job (`python -m f1 update`) writes the published copy, because model output
differs slightly between computers. `python -m f1 eda` rebuilds only this file.

Part A asks what, besides the qualifying position, goes with a podium. Part B looks at the
championships. notebooks/eda.ipynb reads the file and never writes it. The 2027 title chances are not copied
here: that chart points at title-forecast.json, which is rebuilt after every race.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

from f1 import data, model

SEASONS = range(2021, 2027)
OUT = data.ROOT / "frontend" / "public" / "api" / "eda.json"
SHARES = (0.25, 0.5, 0.75)
GAP_BINS = [("under 0.1 s", 0.1), ("0.1-0.2 s", 0.2), ("0.2-0.3 s", 0.3), ("0.3-0.5 s", 0.5), ("0.5-1.0 s", 1.0), ("over 1.0 s", np.inf)]
FORM_BINS = [("under 2", 2), ("2-5", 5), ("5-10", 10), ("10-15", 15), ("15 or more", np.inf)]
SURPRISE_STEP = 5   # the check compares qualifying this many places worse than expected with as expected
SURPRISE_BINS = [("7+ worse", -6.5), ("4-6 worse", -3.5), ("1-3 worse", -0.5), ("as expected", 0.5),
                 ("1-3 better", 3.5), ("4-6 better", 6.5), ("7+ better", np.inf)]


def load_frame(results: pd.DataFrame | None = None) -> pd.DataFrame:
    """One row per driver per race, with the model's own features, all built from earlier races only."""
    results = data.load_results() if results is None else results
    frame = model.add_expected_quali(model.build_features(results[results.season.isin(SEASONS)]))
    return prepare(frame)


def prepare(frame: pd.DataFrame) -> pd.DataFrame:
    frame = frame.assign(podium=frame.finish <= 3, race=frame.season * 100 + frame["round"])
    # podium rate of everyone who qualified in the same position: what the position alone tells you
    slot = frame.quali_position.clip(upper=20)
    return frame.assign(from_position=frame.podium.astype(float).groupby(slot).transform("mean"))


def interval(table: pd.DataFrame, value: str, by: str, n: int = 2000) -> pd.DataFrame:
    """Mean per group with a 95% interval from resampling whole races, since drivers in one race are not independent."""
    table = table.assign(**{value: table[value].astype(float)})
    sums = table.pivot_table(index="race", columns=by, values=value, aggfunc="sum", observed=True).fillna(0)
    counts = table.pivot_table(index="race", columns=by, values=value, aggfunc="count", observed=True).fillna(0)
    pick = np.random.default_rng(7).integers(0, len(sums), (n, len(sums)))
    with np.errstate(invalid="ignore"):
        draws = sums.to_numpy()[pick].sum(axis=1) / counts.to_numpy()[pick].sum(axis=1)
    low, high = np.nanpercentile(draws, [2.5, 97.5], axis=0)
    return pd.DataFrame({"rate": sums.sum() / counts.sum(), "low": low, "high": high, "drivers": counts.sum().astype(int)})


def cut(values: pd.Series, bins: list[tuple[str, float]], right: bool = True) -> pd.Series:
    return pd.cut(values, [-np.inf, *(top for _, top in bins)], labels=[name for name, _ in bins], right=right)


def rows(table: pd.DataFrame, name: str) -> list[dict]:
    out = table.rename_axis(name).reset_index().to_dict("records")
    return [{k: round(float(v), 4) if isinstance(v, float) else int(v) if isinstance(v, np.integer) else v
             for k, v in row.items()} for row in out]


def chart(part: str, title: str, finding: str, meaning: str, **content) -> dict:
    return {"part": part, "title": title, "finding": finding, "meaning": meaning, **content}


# ── Part A: the podium ─────────────────────────────────────────────────────
def podium_by_qualifying(frame: pd.DataFrame) -> dict:
    groups = frame.assign(slot=frame.quali_position.map(lambda p: str(int(p)) if p <= 10 else "11+"))
    order = [*(str(p) for p in range(1, 11)), "11+"]
    table = pd.DataFrame({name: (groups.finish == place).groupby(groups.slot).mean() for place, name in
                          ((1, "first"), (2, "second"), (3, "third"))}).assign(
        podium=groups.podium.groupby(groups.slot).mean(), drivers=groups.groupby("slot").size()).loc[order]
    outside = 1 - frame[frame.quali_position <= 3].podium.sum() / frame.podium.sum()
    return chart("A", "Chance of 1st, 2nd and 3rd by qualifying position",
                 f"Pole reached the podium in {table.podium['1']:.0%} of races, third on the qualifying list in {table.podium['3']:.0%} and sixth in {table.podium['6']:.0%}.",
                 f"Qualifying position is a strong guide, but {outside:.0%} of podium places went to drivers who qualified outside the top three. "
                 "A model has to find those drivers to beat it.",
                 races=int(frame.race.nunique()), x="Qualifying position", y="Chance", data=rows(table, "position"))


def qualifiers_on_podium(frame: pd.DataFrame) -> dict:
    top = frame[frame.quali_position <= 3]
    hits = top.groupby(["season", "race"]).podium.sum().rename("hits").reset_index()
    table = interval(hits, "hits", "season").rename(columns={"rate": "average", "drivers": "races"})
    table["all_three"] = (hits.hits == 3).groupby(hits.season).sum()
    low, high = table.average.idxmin(), table.average.idxmax()
    overlap = table.low.max() <= table.high.min()
    return chart("A", "How many of the top three qualifiers reach the podium",
                 f"On average {hits.hits.mean():.1f} of the top three qualifiers finish on the podium, from {table.average[low]:.1f} in {low} "
                 f"to {table.average[high]:.1f} in {high}. All three did in {int(table.all_three.sum())} of {len(hits)} races.",
                 "This is the score a model has to beat. "
                 + ("The seasons' margins overlap, so the differences between them could be chance, "
                    if overlap else "Seasons differ, ") + "and a model must be compared on the same races.",
                 races=len(hits), x="Season", y="Average out of 3", overall=round(float(hits.hits.mean()), 4), data=rows(table, "season"))


def podium_by_gap(frame: pd.DataFrame) -> dict:
    timed = frame[frame.quali_gap.notna()]
    group = cut(timed.quali_gap, GAP_BINS).astype(str).where(timed.quali_position != 1, "Pole")
    table = interval(timed.assign(group=group), "podium", "group").loc[["Pole", *(name for name, _ in GAP_BINS)]]
    third = timed[timed.quali_position == 3]
    near = third.quali_gap <= third.quali_gap.median()
    return chart("A", "Podium rate by gap to pole",
                 f"Drivers within 0.1 s of pole reached the podium {table.rate['under 0.1 s']:.0%} of the time, against "
                 f"{table.rate['over 1.0 s']:.0%} for those more than a second away.",
                 f"The gap may help to separate drivers with the same position, though the evidence is thin: those who qualified third made the podium {third.podium[near].mean():.0%} of the time "
                 f"when within {third.quali_gap.median():.2f} s of pole and {third.podium[~near].mean():.0%} when further back, on about {int(near.sum())} races each.",
                 races=int(timed.race.nunique()), x="Gap to pole", y="Podium rate", data=rows(table, "gap"))


def podium_by_form(frame: pd.DataFrame) -> dict:
    series = {}
    for name, column in (("driver", "driver_points_form"), ("team", "team_points_form")):
        known = frame[frame[column].notna()]
        series[name] = interval(known.assign(group=cut(known[column], FORM_BINS, right=False).astype(str)), "podium", "group").reindex(
            [label for label, _ in FORM_BINS]).dropna()
    middle = frame[frame.quali_position.between(4, 10) & frame.team_points_form.notna()]
    strong = middle.team_points_form >= 10
    d = series["driver"].rate
    return chart("A", "Podium rate by recent form",
                 f"Drivers averaging {d.index[-1]} points in recent races reached the podium {d.iloc[-1]:.0%} of the time, against {d.iloc[0]:.0%} for those averaging {d.index[0]}.",
                 f"Form tells a model something qualifying does not. Among drivers who qualified 4th to 10th, those in a team averaging 10 or more points per car "
                 f"reached the podium {middle.podium[strong].mean():.0%} of the time, against {middle.from_position[strong].mean():.0%} for their positions in general. "
                 f"For the others it was {middle.podium[~strong].mean():.0%} against {middle.from_position[~strong].mean():.0%}.",
                 races=int(frame[frame.driver_points_form.notna()].race.nunique()), x="Average points per race in recent races (weighted to the latest)",
                 y="Podium rate", data={name: rows(t, "form") for name, t in series.items()})


def logistic(x: np.ndarray, y: np.ndarray, weight: np.ndarray) -> np.ndarray:
    """Weighted logistic regression by Newton's method. The tiny penalty only keeps odd resamples solvable."""
    beta, ridge = np.zeros(x.shape[1]), 1e-4 * np.eye(x.shape[1])
    for _ in range(50):
        p = 1 / (1 + np.exp(-x @ beta))
        step = np.linalg.solve((x * (weight * p * (1 - p))[:, None]).T @ x + ridge, x.T @ (weight * (y - p)) - ridge @ beta)
        beta = beta + step
        if np.abs(step).max() < 1e-6:
            break
    return beta


def surprise_check(seen: pd.DataFrame, n: int = 1000) -> dict:
    """Podium chance from qualifying position and surprise, then with driver and team form added.

    Position and form each enter straight and as a logarithm, so the fit can bend. The effect is the change
    in podium chance, in the same qualifying position, from qualifying SURPRISE_STEP places worse than
    expected instead of as expected, averaged over the top ten qualifiers. Ranges resample whole races.
    """
    seen = seen.dropna(subset=["driver_points_form", "team_points_form"])
    y, surprise = seen.podium.to_numpy(float), seen.quali_surprise.to_numpy(float)
    q, driver, team = (seen[c].to_numpy(float) for c in ("quali_position", "driver_points_form", "team_points_form"))
    position = [np.ones(len(seen)), q, np.log(q)]
    form = [driver, np.log1p(driver), team, np.log1p(team)]
    race, races = pd.factorize(seen.race)
    top = q <= 10
    rng = np.random.default_rng(7)
    weights = [np.ones(len(seen)), *(np.bincount(rng.integers(0, len(races), len(races)), minlength=len(races))[race].astype(float)
                                     for _ in range(n))]

    def effects(columns: list[np.ndarray]) -> dict:
        x = np.column_stack([*columns, surprise])
        # standardised, so the small penalty treats every column alike
        centre, spread = x[:, 1:].mean(axis=0), x[:, 1:].std(axis=0)
        scaled = lambda z: np.column_stack([z[:, 0], (z[:, 1:] - centre) / spread])
        worse, usual = x[top].copy(), x[top].copy()
        worse[:, -1], usual[:, -1] = -SURPRISE_STEP, 0
        fitted, worse, usual = scaled(x), scaled(worse), scaled(usual)
        chance = lambda z, beta: 1 / (1 + np.exp(-z @ beta))
        draws = []
        for w in weights:
            beta = logistic(fitted, y, w)
            draws.append(np.average(chance(worse, beta) - chance(usual, beta), weights=w[top]))
        low, high = np.percentile(draws[1:], [2.5, 97.5])
        return {"effect": round(float(draws[0]), 4), "low": round(float(low), 4), "high": round(float(high), 4)}
    return {"places_worse": SURPRISE_STEP, "races": len(races), "drivers": len(seen),
            "before_form": effects(position), "after_form": effects([*position, *form])}


def podium_by_surprise(frame: pd.DataFrame) -> dict:
    seen = frame[frame.quali_surprise.notna()]
    seen = seen.assign(group=cut(seen.quali_surprise, SURPRISE_BINS).astype(str), extra=seen.podium - seen.from_position)
    order = [name for name, _ in SURPRISE_BINS]
    table = interval(seen, "podium", "group").loc[order]
    table["from_position"] = seen.groupby("group").from_position.mean()
    extra = interval(seen, "extra", "group").loc[order]
    table["extra"], table["extra_low"], table["extra_high"] = extra.rate, extra.low, extra.high
    check = surprise_check(seen)
    before, after = check["before_form"], check["after_form"]
    points = lambda e: f"{e['effect'] * 100:+.1f} percentage points (95% range {e['low'] * 100:+.1f} to {e['high'] * 100:+.1f})"
    clear = lambda e: e["low"] > 0 or e["high"] < 0
    if clear(before) and not clear(after):
        meaning = ("Most of the pattern in the bars is form seen from another angle. The expected position is itself predicted from form, so a driver "
                   "who qualified worse than expected is usually a strong driver in a strong team. Once form is known, the data does not show that "
                   "surprise adds anything, though the range leaves room for a small effect. A model should not count on it as extra information.")
    elif clear(after):
        meaning = "Surprise overlaps with form, but part of its link with the podium remains once form is known, so a model may gain from it."
    else:
        meaning = "The data does not show that surprise helps to predict the podium beyond the qualifying position."
    return chart("A", "Podium rate by qualifying surprise",
                 f"For the same qualifying position, qualifying {SURPRISE_STEP} places worse than expected changes the podium chance by {points(before)}, "
                 f"but by {points(after)} once driver and team form are included.",
                 meaning,
                 races=int(seen.race.nunique()), x="Qualifying compared with expectation (places)", y="Podium rate", data=rows(table, "surprise"), check=check)


# ── Part B: the championships ──────────────────────────────────────────────
KINDS = {"drivers": "driver_id", "constructors": "constructor_id"}


def running_points(results: pd.DataFrame, season: int, column: str) -> pd.DataFrame:
    """Official points (Grand Prix plus sprint) after each round: one row per round, one column per entrant."""
    year = results[(results.season == season) & results.session.isin(["R", "S"])]
    return year.pivot_table(index="round", columns=column, values="points", aggfunc="sum").fillna(0).cumsum()


def champion_gap(results: pd.DataFrame) -> dict:
    out, behind = {}, {}
    for kind, column in KINDS.items():
        out[kind], behind[kind] = [], 0
        names = results.drop_duplicates(column, keep="last").set_index(column)[column.replace("_id", "_name")]
        for season in SEASONS:
            points = running_points(results, season, column)
            champion = points.iloc[-1].idxmax()
            gap = points[champion] - points.drop(columns=champion).max(axis=1)
            behind[kind] += int((gap.iloc[:-1] < 0).any())
            out[kind].append({"season": season, "champion": champion, "champion_name": names[champion], "final_gap": float(gap.iloc[-1]),
                              "rounds": [{"round": int(r), "gap": float(g)} for r, g in gap.items()]})
    closest = {k: min(v, key=lambda s: s["final_gap"]) for k, v in out.items()}
    n = len(SEASONS)
    return chart("B", "Points gap between the eventual champion and the closest rival",
                 f"The eventual champion was behind at some point in {behind['drivers']} of {n} drivers' seasons and {behind['constructors']} of {n} constructors' seasons. "
                 f"The closest finishes were {closest['drivers']['final_gap']:g} points for drivers ({closest['drivers']['season']}) and "
                 f"{closest['constructors']['final_gap']:g} for constructors ({closest['constructors']['season']}).",
                 "A lead can change hands, so a title forecast has to allow for form shifting later in the season.",
                 seasons=n, x="Round", y="Points ahead of the closest rival (negative = behind)", data=out)


def leader_wins(results: pd.DataFrame) -> dict:
    out = {}
    for kind, column in KINDS.items():
        out[kind] = []
        for share in SHARES:
            won = []
            for season in SEASONS:
                points = running_points(results, season, column)
                now = points.iloc[int(len(points) * share) - 1]
                leaders = now.index[now == now.max()]  # a shared lead has no single leader, so it does not count as a win
                won.append(len(leaders) == 1 and leaders[0] == points.iloc[-1].idxmax())
            out[kind].append({"after": f"{share:.0%}", "won": int(sum(won)), "of": len(won),
                              "seasons_lost": [s for s, w in zip(SEASONS, won) if not w]})
    d, c = out["drivers"], out["constructors"]
    say = lambda x: f"{x['won']} of {x['of']}"
    return chart("B", "How often the championship leader went on to win",
                 f"The drivers' leader after {d[0]['after']} of races won the title in {say(d[0])} seasons, and after {d[2]['after']} in {say(d[2])}. "
                 f"For constructors it was {say(c[0])} and {say(c[2])}.",
                 "These are counts from six seasons, which means only six champions per title. That is too few to turn into probabilities, "
                 "so the 2027 chances come from simulating races, not from counting past champions.",
                 seasons=len(SEASONS), x="Share of races completed", y="Seasons", data=out)


def title_chances() -> dict:
    """Only a pointer: the numbers and the finding live in title-forecast.json, which every update rebuilds."""
    return {"part": "B", "title": "2027 title chances", "live": "title-forecast",
            "meaning": "The chances come from simulating the remaining races many times. The range covers 80% of simulated seasons. "
                       "Early in the season it is wide, because form can still change.",
            "x": "Chance of the title", "y": "Expected points, with the likely range"}


def build(frame: pd.DataFrame, results: pd.DataFrame) -> dict:
    return {"seasons": list(SEASONS), "races": int(frame.race.nunique()), "charts": {
        "podium_by_qualifying": podium_by_qualifying(frame), "qualifiers_on_podium": qualifiers_on_podium(frame),
        "podium_by_gap": podium_by_gap(frame), "podium_by_form": podium_by_form(frame),
        "podium_by_surprise": podium_by_surprise(frame), "champion_gap": champion_gap(results),
        "leader_wins": leader_wins(results), "title_chances": title_chances()}}


def payload(results: pd.DataFrame | None = None, frame: pd.DataFrame | None = None) -> dict:
    """`frame` = load_frame(results), if the caller already has it."""
    results = data.load_results() if results is None else results
    results = results[results.season.isin(SEASONS)]
    return build(load_frame(results) if frame is None else frame, results)


def write(path: Path = OUT) -> None:
    data.write_text(path, json.dumps(payload(), ensure_ascii=False, allow_nan=False))
