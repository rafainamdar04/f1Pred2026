# Can a model beat qualifying at predicting the F1 podium?

*Draft. The tables and figures between the hidden marks are filled in by `python -m f1 backtest` and by every site update, so they match the website.*

## 1. Question

Qualifying sets the order in which cars start a Formula 1 race, and starting near the front helps. So a simple prediction is already good: the top three qualifiers will be the top three finishers. This project asks whether a model can do better.

> Can a model predict the F1 podium (1st, 2nd, 3rd) better than qualifying positions alone?

The answer so far, on past races:

<!-- answer:start -->
**Partly: on past races its chances for each podium place are better, but it does not clearly name more of the podium drivers.**

- Chances: the driver who really finished in each podium place was typically given a 17% chance by the model and 14% from qualifying position alone. That gain is clear.
- Podium drivers named: 1.98 of 3 per race for the model, 1.92 for the top three qualifiers. The difference is +0.06 (95% range -0.03 to +0.16), so it could be luck.
- Recent seasons: the gain in the chances is smaller in 2025-2026 (0.08 in log loss) than in 2022-2024 (0.26). In podium drivers named it is +0.09 against +0.04 per race, and neither is clear.
- Inputs: gap to pole, team form and qualifying surprise add nothing measurable once the other inputs are known.
- Smaller model: with only qualifying position and driver form, log loss is 1.75, against 1.76 for the full model (lower is better).
<!-- answer:end -->

A second result is each driver's and constructor's chance of winning the 2027 title.

## 2. Data

Race, sprint and qualifying results come from the public Jolpica F1 API. Each past season is checked against the official driver and constructor standings before it is accepted.

<!-- data:start -->
The data covers 137 Grands Prix from 2021 to 2026.
<!-- data:end -->

"Qualifying position" means the official qualifying order, before grid penalties. That is what is known when a prediction is made, so the model and the baseline are both trained and tested on it. The official starting grid is used only for the few drivers without a qualifying position.

## 3. Exploring the data

**What goes with a podium**

<!-- podium-findings:start -->
- **Chance of 1st, 2nd and 3rd by qualifying position.** Pole reached the podium in 79% of races, third on the qualifying list in 47% and sixth in 9%.
- **How many of the top three qualifiers reach the podium.** On average 1.96 of the top three qualifiers finish on the podium, from 1.70 in 2026 to 2.25 in 2025. All three did in 30 of 137 races.
- **Podium rate by gap to pole.** Drivers within 0.1 s of pole reached the podium 61% of the time, against 2% for those more than a second away.
- **Podium rate by recent form.** Drivers averaging 15 or more points in recent races reached the podium 70% of the time, against 1% for those averaging under 2.
- **Podium rate by qualifying surprise.** For the same qualifying position, qualifying 5 places worse than expected changes the podium chance by +14.4 percentage points (95% range +10.4 to +18.0), but by -2.3 percentage points (95% range -8.2 to +4.0) once driver and team form are included.
<!-- podium-findings:end -->

Qualifying is a strong guide but leaves room for improvement. Form goes with podiums too. Qualifying surprise looks useful at first, but it overlaps with form: the expected position is itself predicted from form.

**How titles are won**

<!-- title-findings:start -->
- **Points gap between the eventual champion and the closest rival.** The eventual champion was behind at some point in 4 of 6 drivers' seasons and 3 of 6 constructors' seasons. The closest finishes were 2 points for drivers (2025) and 14 for constructors (2024).
- **How often the championship leader went on to win.** The drivers' leader after 25% of races won the title in 4 of 6 seasons, and after 75% in 5 of 6. For constructors it was 3 of 6 and 6 of 6.
<!-- title-findings:end -->

These are counts from very few champions, so they are not used as probabilities.

## 4. Model

The podium model is a Plackett-Luce model. Each driver gets a strength from five inputs: qualifying position, gap to pole, driver form, team form and qualifying surprise (how far the driver beat or missed the position predicted before the weekend). The chance of winning grows with strength. Second place is shared out the same way among the remaining drivers, then third. This gives every driver a chance of finishing 1st, 2nd and 3rd.

The weights are fitted on the top three finishers of all earlier races, with a penalty that keeps them moderate. Scaling, and the typical values used for new drivers and teams, also come from earlier races only. The baseline is the same model with qualifying position as its only input.

The first version of this project leaked future results into training. Now each race is predicted only from earlier races, and automated tests change later results to check that a prediction does not move.

## 5. Background check

Each past race was predicted by models fitted only on the races before it. The typical chance is what a model usually gave the driver who really finished in each podium place. Log loss is the same thing on another scale, where lower is better.

<!-- results:start -->
115 races, 2022-2026. Each was predicted by a model fitted only on earlier races. These are not predictions published at the time. In brackets: 95% range from resampling races.

| Races | Model | Podium drivers correct, of 3 | Exact positions correct, of 3 | Typical chance given to the real result | Log loss (lower is better) |
|---|---|---|---|---|---|
| All, 2022-2026 (115) | **Podium model** | 1.98 (1.85 to 2.11) | 1.07 (0.91 to 1.23) | 17% | 1.76 (1.67 to 1.86) |
| All, 2022-2026 (115) | Only qualifying position and driver form | 1.99 (1.86 to 2.12) | 1.11 (0.95 to 1.28) | 17% | 1.75 (1.67 to 1.84) |
| All, 2022-2026 (115) | Qualifying position only | 1.92 (1.80 to 2.04) | 0.97 (0.83 to 1.12) | 14% | 1.95 (1.86 to 2.04) |
| All, 2022-2026 (115) | Podium model minus qualifying | +0.06 (-0.03 to +0.16) | +0.10 (-0.07 to +0.26) | | -0.19 (-0.25 to -0.13) |
| 2022-2024 (68) | Podium model minus qualifying | +0.04 (-0.09 to +0.18) | +0.28 (+0.07 to +0.50) | | -0.26 (-0.35 to -0.17) |
| 2025-2026 (47) | Podium model minus qualifying | +0.09 (-0.06 to +0.23) | -0.17 (-0.43 to +0.09) | | -0.08 (-0.15 to -0.01) |
<!-- results:end -->

The full table for each period is in [backtest.md](backtest.md). To see what each input adds, the model was fitted again without it. If log loss goes up, the input was helping. An effect is clear only when its range leaves out zero.

<!-- inputs:start -->
| Input removed | Change in log loss (+ = worse) | Change in podium drivers correct |
|---|---|---|
| Qualifying position | +0.124 (+0.071 to +0.183) | -0.08 (-0.15 to -0.01) |
| Gap to pole | -0.008 (-0.027 to +0.006) | +0.03 (-0.01 to +0.08) |
| Driver form | +0.040 (+0.017 to +0.061) | -0.05 (-0.11 to +0.01) |
| Team form | +0.004 (-0.016 to +0.024) | -0.01 (-0.07 to +0.05) |
| Qualifying surprise | -0.002 (-0.009 to +0.005) | +0.00 (-0.05 to +0.05) |
<!-- inputs:end -->

The smaller model was added after seeing these results. It is a comparison, not a replacement: the live model stays fixed for 2027.

## 6. Title forecast

The rest of the season is simulated many times from the current points. Stronger drivers are more likely to finish ahead, and each simulated season gives every team and driver a random shift in form, because the order in March may not last. Strength comes from a separate decision-tree model of recent form, averaged over several versions so that one lucky fit does not pick the favourite. The title chance is the share of simulated seasons won.

<!-- title:start -->
Form through the Abu Dhabi Grand Prix 2026, 24 races to go, 20,000 simulated seasons.

| Title | Chance (points range covering 80% of simulated seasons) | Verdict |
|---|---|---|
| Drivers | Andrea Kimi Antonelli 36% (180 to 349), Max Verstappen 31% (171 to 339), Oscar Piastri 8% (125 to 279) | Too close to call: Andrea Kimi Antonelli and Max Verstappen |
| Constructors | Mercedes 38% (320 to 591), Red Bull Racing 27% (295 to 557), McLaren 19% (268 to 526) | Favourite: Mercedes |
<!-- title:end -->

## 7. Plan for 2027

- **Before qualifying:** predict the qualifying order. It is frozen when qualifying starts, or sprint qualifying on a sprint weekend.
- **After qualifying:** save the model's podium and the top three qualifiers together. Both are frozen when the race starts, and nothing is added later.
- **After the race:** score both podiums, add the result, retrain, and save the title chances for that round.

Inputs and settings stay the same all season. Only the training data grows. The measures are the three used above, on the same races for both.

<!-- live:start -->
Starts at Bahrain. No 2027 race has been scored yet.
<!-- live:end -->

## 8. Limits

- **2027 is the real test.** The 2021 to 2026 seasons were used to explore the data and build the model, so results on them can flatter it.
- **Title chances cannot be proved.** There is one champion per title a year, which is far too few to show the chances right or wrong.
<!-- preseason:start -->
- **Pre-season forecasts are weak.** The forecast made before a season starts has often been wrong: replayed on 2022 to 2026, its favourite missed 6 of 10 titles.
<!-- preseason:end -->
- **Few races.** A season has about two dozen, so a small difference between the model and qualifying can be luck.
- **Missing information.** Grid penalties, weather, tyres, practice sessions and car reliability are not used.

## AI assistance

This project was built with AI assistance. Claude (Anthropic), used through Claude Code, wrote and tested much of the pipeline and website code, ran the analyses, and drafted this report. The author set the research question, the rules for the data and testing, and the direction of the work.
