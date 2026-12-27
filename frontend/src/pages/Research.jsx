import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { S, DISPLAY } from '../constants/styles';
import { Eyebrow, ForecastPanel, SectionHeader, Table } from '../components/ui';
import { Columns, Figure, LeadPanels, Ranges, SeasonCounts } from '../components/charts';
import { gp, pct, signed } from '../utils/format';

const BLUE = '#257de0', ORANGE = '#f47230';
const PLACES = [['first', '1st', '#84b9f3'], ['second', '2nd', '#257de0'], ['third', '3rd', '#1757ac']];
const RATE_TICKS = [0, 0.25, 0.5, 0.75, 1];
const span = (r) => `${pct(r.low)} to ${pct(r.high)}`;

function Block({ title, children }) {
  return (
    <section style={{ ...S.panel, padding: '24px 28px', marginBottom: '12px' }}>
      {title && <h3 style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: '20px', color: '#fff', marginBottom: '10px' }}>{title}</h3>}
      <div style={{ ...S.text, display: 'flex', flexDirection: 'column', gap: '10px' }}>{children}</div>
    </section>
  );
}

function List({ items }) {
  return (
    <ul style={{ display: 'flex', flexDirection: 'column', gap: '8px', listStyle: 'none' }}>
      {items.map(([name, text]) => (
        <li key={name} style={{ paddingLeft: '12px', borderLeft: '2px solid rgba(225,6,0,.4)' }}><b style={{ color: '#dedede', fontWeight: 600 }}>{name}:</b> {text}</li>
      ))}
    </ul>
  );
}

/* ── Part A: the podium ── */
const rate = (rows, key) => rows.map((r) => ({
  label: r[key], parts: [{ name: 'Podium', value: r.rate, color: BLUE }], low: r.low, high: r.high, mark: r.from_position,
  note: `${pct(r.rate)} reached the podium\n95% range ${span(r)}\n${r.drivers} drivers${r.from_position == null ? '' : `\nUsual for the position: ${pct(r.from_position)}`}`,
}));
const rateTable = (rows, key, name) => ({ head: [name, 'Podium rate', '95% range', 'Drivers'], rows: rows.map((r) => [r[key], pct(r.rate), span(r), r.drivers]) });
const text = (c) => ({ title: c.title, finding: c.finding, meaning: c.meaning });

function PodiumCharts({ charts }) {
  const { podium_by_qualifying: byPosition, qualifiers_on_podium: perSeason, podium_by_gap: byGap, podium_by_form: byForm, podium_by_surprise: bySurprise } = charts;
  const { before_form: before, after_form: after, places_worse: worse } = bySurprise.check;
  const points = (e) => `${signed(e.effect * 100, 1)} points (${signed(e.low * 100, 1)} to ${signed(e.high * 100, 1)})`;
  return (
    <>
      <Figure {...text(byPosition)} sub={`Share of drivers finishing 1st, 2nd or 3rd, by qualifying position. ${byPosition.races} races.`}
        legend={PLACES.map(([, name, color]) => ({ name, color }))}
        table={{ head: ['Qualified', '1st', '2nd', '3rd', 'Podium'], rows: byPosition.data.map((r) => [r.position, pct(r.first), pct(r.second), pct(r.third), pct(r.podium)]) }}>
        <Columns max={1} ticks={RATE_TICKS} rows={byPosition.data.map((r) => ({
          label: r.position, parts: PLACES.map(([key, name, color]) => ({ name, value: r[key], color })),
          note: `Qualified ${r.position}\n1st ${pct(r.first)}, 2nd ${pct(r.second)}, 3rd ${pct(r.third)}`,
        }))} />
      </Figure>
      <Figure {...text(perSeason)} sub={`Average per race, out of 3. White line: 95% range. ${perSeason.races} races.`}
        table={{ head: ['Season', 'Average', '95% range', 'Races', 'All three'], rows: perSeason.data.map((r) => [r.season, r.average.toFixed(2), `${r.low.toFixed(2)} to ${r.high.toFixed(2)}`, r.races, r.all_three]) }}>
        <Columns max={3} ticks={[0, 1, 2, 3]} format={(v) => (Number.isInteger(v) ? v : v.toFixed(2))} rows={perSeason.data.map((r) => ({
          label: String(r.season), parts: [{ name: 'Average', value: r.average, color: BLUE }], low: r.low, high: r.high,
          note: `${r.average.toFixed(2)} of 3 on average\n95% range ${r.low.toFixed(2)} to ${r.high.toFixed(2)}\nAll three in ${r.all_three} of ${r.races} races`,
        }))} />
      </Figure>
      <Figure {...text(byGap)} sub={`Podium rate by gap to the pole time. White line: 95% range. ${byGap.races} races.`} table={rateTable(byGap.data, 'gap', 'Gap')}>
        <Columns max={1} ticks={RATE_TICKS} rows={rate(byGap.data, 'gap')} />
      </Figure>
      <Figure {...text(byForm)} sub={`Podium rate by average points in recent races, latest counting most. White line: 95% range. ${byForm.races} races.`}
        table={{ head: ['Form', 'Driver form', 'Team form'], rows: byForm.data.driver.map((r, i) => [r.form, pct(r.rate), pct(byForm.data.team[i].rate)]) }}>
        <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '28px' }}>
          {[['Driver form', byForm.data.driver], ['Team form, per car', byForm.data.team]].map(([name, rows]) => (
            <div key={name}><div style={{ ...S.label, marginBottom: '14px' }}>{name}</div><Columns max={1} ticks={RATE_TICKS} height={160} rows={rate(rows, 'form')} /></div>
          ))}
        </div>
      </Figure>
      <Figure {...text(bySurprise)} sub={`Places better or worse than a forecast made from earlier races only. ${bySurprise.races} races.`}
        legend={[{ name: 'Podium rate', color: BLUE }, { name: 'Usual rate for the same qualifying position', color: ORANGE, line: true }]} table={rateTable(bySurprise.data, 'surprise', 'Surprise')}>
        <Columns max={0.4} ticks={[0, 0.1, 0.2, 0.3, 0.4]} rows={rate(bySurprise.data, 'surprise')} />
        <div style={{ ...S.label, margin: '28px 0 12px' }}>Change in podium chance from qualifying {worse} places worse than expected</div>
        <Ranges limit={0.25} rows={[
          { label: 'Same qualifying position', value: before.effect, low: before.low, high: before.high, text: points(before) },
          { label: 'Same position, driver form and team form', value: after.effect, low: after.low, high: after.high, text: points(after) },
        ]} />
      </Figure>
    </>
  );
}

/* ── Part B: the championships ── */
const BOARDS = [['Drivers', 'drivers', 'driver_name', 'driver_id'], ['Constructors', 'constructors', 'constructor_name', 'constructor_id']];
const pair = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '32px', alignItems: 'start' };

function TitleCharts({ charts, seasons, forecast }) {
  const { champion_gap: gap, leader_wins: leaders, title_chances: chances } = charts;
  const say = (board) => {
    const { too_close, leaders: names } = forecast.verdict[board];
    return too_close ? `the ${board}' title is too close to call between ${names.join(' and ')}` : `the favourite for the ${board}' title is ${names[0]}`;
  };
  return (
    <>
      <Figure {...text(gap)} sub="Points ahead of the closest rival after each round. Each panel has its own scale; the thin line is level."
        legend={[{ name: 'Champion’s lead', color: BLUE, line: true }, { name: 'Behind', color: ORANGE }]}
        table={{ head: ['Season', 'Drivers’ champion', 'Won by', 'Constructors’ champion', 'Won by '], rows: gap.data.drivers.map((d, i) => [d.season, d.champion_name, d.final_gap, gap.data.constructors[i].champion_name, gap.data.constructors[i].final_gap]) }}>
        <div className="m-stack" style={pair}>
          {BOARDS.map(([name, board]) => <div key={board}><div style={{ ...S.label, marginBottom: '14px' }}>{name}</div><LeadPanels seasons={gap.data[board]} /></div>)}
        </div>
      </Figure>
      <Figure {...text(leaders)} sub="Seasons in which the leader at that point won the title. Filled = won."
        table={{ head: ['After', 'Drivers', 'Constructors'], rows: leaders.data.drivers.map((r, i) => [r.after, `${r.won} of ${r.of}`, `${leaders.data.constructors[i].won} of ${leaders.data.constructors[i].of}`]) }}>
        <div className="m-stack" style={pair}>
          {BOARDS.map(([name, board]) => <div key={board}><div style={{ ...S.label, marginBottom: '14px' }}>{name}</div><SeasonCounts rows={leaders.data[board]} seasons={seasons} /></div>)}
        </div>
      </Figure>
      {forecast && (
        <Figure title={chances.title} meaning={chances.meaning} finding={`With ${forecast.races_remaining} races to go, ${say('drivers')}, and ${say('constructors')}.`}
          sub={`Top five, with the likely range of points. Updated after every race. Form through ${gp(forecast.form_through)}.`}>
          <div className="m-stack" style={{ ...pair, gap: '16px' }}>
            {BOARDS.map(([name, board, nameKey, idKey]) => <ForecastPanel key={board} title={name} rows={forecast[board].slice(0, 5)} nameKey={nameKey} idKey={idKey} tooClose={forecast.verdict[board].too_close} />)}
          </div>
        </Figure>
      )}
    </>
  );
}

/* ── Background check ── */
const PLAIN = { drivers: 'Podium drivers correct, of 3', exact: 'Exact positions correct, of 3', log_loss: 'Log loss (lower is better)' };
const years = (seasons) => `${seasons[0]} to ${seasons.at(-1)}`;
// coloured only when the 95% range leaves out zero
const verdict = (x, lowerIsBetter) => (x.low <= 0 && x.high >= 0 ? '#dedede' : (x.value > 0) !== lowerIsBetter ? '#34d058' : '#E10600');
const interval = (x, digits) => `${signed(x.low, digits)} to ${signed(x.high, digits)}`;

function CheckTable({ title, part }) {
  const row = (key) => {
    const d = part.difference[key];
    return [PLAIN[key], part.model[key].value.toFixed(2), part.small[key].value.toFixed(2), part.baseline[key].value.toFixed(2), { v: signed(d.value), color: verdict(d, key === 'log_loss') }, interval(d, 2)];
  };
  return (
    <div style={{ marginBottom: '20px' }}>
      <div style={{ ...S.label, marginBottom: '10px' }}>{title} · {part.races} races</div>
      <Table head={['Average per race', 'Full model', 'Smaller model', 'Qualifying', 'Full − qualifying', '95% range']} rows={[
        row('drivers'), row('exact'),
        ['Typical chance given to the real result', pct(part.model.typical_chance), pct(part.small.typical_chance), pct(part.baseline.typical_chance), '', ''],
        row('log_loss'),
      ]} />
    </div>
  );
}

function Check({ check }) {
  return (
    <>
      <p style={{ ...S.text, marginBottom: '12px' }}>
        Each race was predicted by a model fitted only on earlier races. None of this was published before those races. “Qualifying” is the same model with
        qualifying position as its only input, so its podium is the top three qualifiers. The smaller model uses only {check.small_inputs.map((x) => x.toLowerCase()).join(' and ')}, and is here for comparison: it is not used live.
      </p>
      <p style={{ ...S.text, marginBottom: '24px' }}>
        <b style={{ color: '#dedede', fontWeight: 600 }}>Log loss in plain words:</b> look at the driver who actually finished in each podium place, and ask what chance the model had given them. Log loss
        sums that up over all races. For the full model it is {check.model.log_loss.value.toFixed(2)}, which means a typical chance of {pct(check.model.typical_chance)}. For qualifying alone it
        is {check.baseline.log_loss.value.toFixed(2)}, or {pct(check.baseline.typical_chance)}. A higher typical chance, so a lower log loss, is better.
      </p>
      <CheckTable title={`All races, ${years(check.seasons)}`} part={check} />
      {check.periods.map((p) => <CheckTable key={p.seasons[0]} title={years(p.seasons)} part={p} />)}
      <p style={{ ...S.text, fontSize: '12px' }}>A difference is coloured only when its 95% range leaves out zero. On a phone, swipe a table sideways to see the difference and its range. The model’s settings were compared on {years(check.settings_chosen_on)}.</p>
    </>
  );
}

function Inputs({ check }) {
  const clear = check.without.filter((r) => r.log_loss.low > 0).map((r) => r.label.toLowerCase());
  const rest = check.without.filter((r) => r.log_loss.low <= 0).map((r) => r.label.toLowerCase());
  return (
    <>
      <p style={{ ...S.text, marginBottom: '20px' }}>
        The model was fitted again without each input in turn. If log loss goes up, the input was helping.
        {clear.length > 0 && ` Clearly helping: ${clear.join(', ')}.`}{rest.length > 0 && ` No clear effect: ${rest.join(', ')}.`}
      </p>
      <Table head={['Input removed', 'Change in log loss', '95% range']} rows={check.without.map((r) => [
        r.label, { v: signed(r.log_loss.value, 3), color: r.log_loss.low > 0 ? '#34d058' : r.log_loss.high < 0 ? '#E10600' : '#dedede' }, interval(r.log_loss, 3),
      ])} />
    </>
  );
}

/* ── How it works ── */
const STAGES = [
  ['Before qualifying', '1. Qualifying', 'A ranking model predicts the qualifying order from past results.'],
  ['After qualifying', '2. Podium', 'The podium model gives every driver a chance of finishing 1st, 2nd and 3rd.'],
  ['After the race', '3. Update', 'The result is added, everything is trained again, and the title chances are worked out again.'],
];

function Method({ forecast }) {
  return (
    <>
      <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '12px', marginBottom: '12px' }}>
        {STAGES.map(([when, title, what]) => (
          <div key={title} style={{ ...S.panel, padding: '18px 20px' }}>
            <div style={{ ...S.label, marginBottom: '6px' }}>{when}</div>
            <div style={{ ...S.panelTitle, marginBottom: '6px' }}>{title}</div>
            <div style={{ fontSize: '12px', lineHeight: 1.6, color: '#888' }}>{what}</div>
          </div>
        ))}
      </div>
      <Block title="The podium model">
        <List items={[
          ['Qualifying position', 'the official order before grid penalties, because that is all that is known when the prediction is made. The starting grid is used only for the few drivers without a qualifying position.'],
          ['Gap to pole', 'in seconds, from each driver’s last timed qualifying lap.'],
          ['Driver form', 'average points over the last 20 races, with recent races weighted most. Points use today’s scoring table for every season.'],
          ['Team form', 'the same average for the team’s cars.'],
          ['Qualifying surprise', 'how far the driver beat or missed the qualifying position predicted before the weekend.'],
        ]} />
        <p>
          Each input has one weight, and together they give a driver a strength. The stronger a driver, the likelier the win. Second place is then shared out
          the same way among the drivers left, and then third. This is called a Plackett-Luce model. The weights are fitted on the top three of every earlier race,
          with a small penalty that keeps them moderate. A driver or team without history gets the typical value from earlier races.
        </p>
      </Block>
      <Block title="No future results">
        <p>Inputs for a race are built only from earlier races, and each model is trained only on earlier races. An automated test changes a race and everything after it, then checks that the prediction for that race stays the same.</p>
        <p>The qualifying prediction is frozen when qualifying starts (sprint qualifying on sprint weekends), and the podium prediction when the race starts. Nothing is filled in later. Inputs and settings stay the same all season; only the training data grows.</p>
      </Block>
      <Block title="Title chances">
        <p>
          The rest of the season is simulated {forecast ? forecast.simulations.toLocaleString('en-GB') : 'many'} times from the current points. Stronger drivers are more likely to finish ahead, and each
          simulated season gives every team and driver a random shift in form. Strength comes from a separate decision-tree model of recent form{forecast ? `, averaged over ${forecast.model_versions} random versions` : ''}.
          The title chance is the share of simulated seasons won.{forecast && ` When the top two are within ${Math.round(forecast.close_margin * 100)} percentage points, it is called too close.`}
        </p>
      </Block>
    </>
  );
}

/* ── Main ── */
export function Research() {
  const { data: check } = useApi('/api/podium-check');
  const { data: eda } = useApi('/api/eda');
  const { data: forecast } = useApi('/api/title-forecast');
  const { hash } = useLocation();
  const ready = Boolean(check && eda && forecast);
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [ready, hash]);

  if (!ready) return <div className="m-wrap" style={{ ...S.wrap, ...S.text, paddingTop: '56px' }}>Loading…</div>;
  const [first, last] = [eda.seasons[0], eda.seasons.at(-1)];
  const before = check.preseason;
  const section = { marginBottom: '64px', scrollMarginTop: '72px' };

  return (
    <div className="m-wrap" style={S.wrap}>
      <section style={{ padding: '56px 0 56px' }}>
        <Eyebrow>Research</Eyebrow>
        <h1 style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 'clamp(28px, 4vw, 52px)', lineHeight: 1, letterSpacing: '-.5px', color: '#fff', maxWidth: '860px', marginBottom: '20px' }}>
          Can a model predict the F1 podium better than qualifying positions alone?
        </h1>
        <div style={{ ...S.panel, borderTop: '2px solid #E10600', padding: '22px 24px' }}>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: '22px', lineHeight: 1.25, color: '#fff', marginBottom: '14px' }}>{check.answer.sentence}</div>
          <div style={S.text}><List items={check.answer.points.map((p) => [p.slice(0, p.indexOf(':')), p.slice(p.indexOf(':') + 1)])} /></div>
        </div>
        <p style={{ ...S.text, marginTop: '16px' }}>A second result is each driver’s and constructor’s chance of winning the {forecast.season} title.</p>
      </section>

      <section style={section}>
        <SectionHeader eyebrow="Exploring the data · part A" title="What goes with a podium" meta={`${eda.races} races, ${first} to ${last}`} />
        <PodiumCharts charts={eda.charts} />
      </section>
      <section style={section}>
        <SectionHeader eyebrow="Exploring the data · part B" title="How titles are won" meta={`${eda.seasons.length} seasons`} />
        <TitleCharts charts={eda.charts} seasons={eda.seasons} forecast={forecast} />
      </section>
      <section style={section}>
        <SectionHeader eyebrow="Background check" title="Model vs Qualifying, Past Races" />
        <Check check={check} />
      </section>
      <section style={section}>
        <SectionHeader eyebrow="Background check" title="Which Inputs Matter" />
        <Inputs check={check} />
      </section>
      <section id="method" style={section}>
        <SectionHeader eyebrow="Method" title="How It Works" />
        <Method forecast={forecast} />
      </section>
      <section style={{ ...section, marginBottom: '80px' }}>
        <SectionHeader eyebrow="Limits" title="What This Cannot Show" />
        <Block>
          <List items={[
            ['Past data is used up', `${first} to ${last} was used to explore the data and build the model, so ${forecast.season} is the real test. Settings were compared on ${check.settings_chosen_on[0]} to ${check.settings_chosen_on.at(-1)}, which flatters both methods a little.`],
            ['One champion a year', 'one champion per title per season cannot prove the title chances right or wrong.'],
            ['Pre-season forecasts', `the title forecast made before a season starts has often been wrong. Replayed on ${years(before.seasons)}, its favourite missed ${before.favourite_missed} of ${before.titles} titles.`],
            ['Few races', 'a season has about two dozen races, so a small difference between the model and qualifying can be luck.'],
            ['Grid penalties', 'the model does not know about them, so a driver who starts further back than they qualified is predicted too high.'],
            ['Missing inputs', 'weather, tyres, practice sessions and car reliability are not used.'],
            ['Late data', 'if qualifying results arrive after the race starts, there is no podium prediction for that race.'],
          ]} />
        </Block>
      </section>
    </div>
  );
}
