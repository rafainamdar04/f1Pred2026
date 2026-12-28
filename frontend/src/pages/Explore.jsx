import { useApi } from '../hooks/useApi';
import { useArrival } from '../hooks/useArrival';
import { getTeamColor } from '../constants/teamColors';
import { RED, T } from '../constants/styles';
import { Bars, DataTable } from '../components/data';
import { about, capital, checkSides, lastName, pct, teamName, word, years } from '../utils/format';

const SECTIONS = [['podium', 'Podium analysis'], ['titles', 'Championship analysis'], ['check', 'Test on past races'], ['how', 'How it works'], ['limits', 'Limits']];
const PLACES = [['first', '1st', RED], ['second', '2nd', '#ff7a70'], ['third', '3rd', '#ffc9c5']];
const AMBER = '#ffb454';
const grid = (min, gap) => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${min}px), 1fr))`, gap });
const bold = { ...T.label, fontWeight: 600, color: '#fff' };

function Section({ id, title, sub, children }) {
  return (
    <section id={id} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <h2 style={T.l}>{title}</h2>
      {sub && <p style={T.small}>{sub}</p>}
      {children}
    </section>
  );
}

function Figure({ title, note, wide, children }) {
  return (
    <article style={{ display: 'flex', flexDirection: 'column', gap: '18px', minWidth: 0, gridColumn: wide ? '1 / -1' : undefined }}>
      <h3 style={T.sub}>{title}</h3>
      {children}
      {note && <p style={T.small}>{note}</p>}
    </article>
  );
}

/* ── What decides a podium ── */
function PodiumFigures({ charts }) {
  const { podium_by_qualifying: byPosition, qualifiers_on_podium: perSeason, podium_by_gap: byGap, podium_by_form: byForm } = charts;
  const rates = (rows, label) => rows.map((r) => ({ label: label(r), value: r.rate, text: pct(r.rate) }));
  const top = (rows) => Math.max(0.85, ...rows.map((r) => r.rate));
  return (
    <div style={grid(300, '64px')}>
      <Figure wide title={`Pole reaches the podium ${pct(byPosition.data[0].podium)} of the time`} note={`${pct(1 - perSeason.overall / 3)} of podium places went to drivers who qualified outside the top three.`}>
        <Bars strong max={1} labelWidth={44} height={22} rows={byPosition.data.slice(0, 8).map((r) => ({ label: `P${r.position}`, text: pct(r.podium), parts: PLACES.map(([key, , color]) => ({ value: r[key], color })) }))} />
        <div style={{ display: 'flex', gap: '18px', fontSize: '16px', color: '#c4c4c4' }}>
          {PLACES.map(([key, name, color]) => <span key={key}><span style={{ display: 'inline-block', width: '12px', height: '12px', background: color, marginRight: '6px' }} />{name}</span>)}
        </div>
      </Figure>
      <Figure title={`The top three qualifiers fill ${about(perSeason.overall)} of three places`} note="Average per race, out of 3.">
        <Bars max={3} labelWidth={60} rows={perSeason.data.map((r) => ({ label: String(r.season), value: r.average, text: r.average.toFixed(1) }))} />
      </Figure>
      <Figure title="The closer to pole, the better" note="Podium rate by gap to pole.">
        <Bars max={top(byGap.data)} labelWidth={100} rows={rates(byGap.data, (r) => capital(r.gap))} />
      </Figure>
      <Figure title="Recent form adds something new" note="Podium rate by average points in recent races.">
        <Bars max={top(byForm.data.driver)} labelWidth={110} rows={rates(byForm.data.driver, (r) => `${r.form.replace(' or more', '+')} pts`)} />
      </Figure>
    </div>
  );
}

/* ── How titles are won ── */
function LeadBars({ season, champion, final_gap, rounds }) {
  const gaps = rounds.map((r) => r.gap);
  const high = Math.max(0, ...gaps), scale = 50 / (high - Math.min(0, ...gaps) || 1);
  const step = 120 / gaps.length, zero = 2 + high * scale;
  const behind = gaps.filter((g) => g < 0).length;
  return (
    <div>
      <svg viewBox="0 0 120 54" role="img" aria-label={`Behind after ${behind} of ${gaps.length} rounds`} style={{ display: 'block', width: '100%', height: 'auto' }}>
        {gaps.map((g, i) => <rect key={i} x={i * step} y={g > 0 ? zero - g * scale : zero} width={step - 1} height={Math.max(0.6, Math.abs(g) * scale)} fill={g < 0 ? AMBER : '#dedede'} />)}
      </svg>
      <div style={{ color: '#fff', marginTop: '4px' }}>{season} {champion}</div>
      <div style={{ color: '#c0c0c0' }}>by {final_gap}</div>
    </div>
  );
}

function LeadGrid({ seasons, name }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '16px 14px' }}>
      {seasons.map((s) => <LeadBars key={s.season} {...s} champion={name(s.champion_name)} />)}
    </div>
  );
}

function LeaderDots({ title, rows }) {
  return (
    <div>
      <div style={{ color: '#c4c4c4', marginBottom: '10px' }}>{title}</div>
      {rows.map((r) => (
        <div key={r.after} style={{ marginBottom: '12px' }}>
          <div style={{ marginBottom: '5px' }}>After {r.after} of races: {r.won} of {r.of}</div>
          <div aria-hidden="true" style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
            {Array.from({ length: r.of }, (_, i) => <span key={i} style={{ width: '14px', height: '14px', borderRadius: '50%', background: i < r.won ? RED : '#333' }} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

function PointRanges({ title, rows }) {
  const max = Math.ceil((Math.max(...rows.map((r) => r.high)) + 10) / 20) * 20;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
      <div style={{ color: '#c4c4c4' }}>{title}, points at season end</div>
      {rows.map((r) => (
        <div key={r.name} style={{ display: 'grid', gridTemplateColumns: '92px minmax(0, 1fr) 76px', gap: '12px', alignItems: 'center' }}>
          <span style={bold}>{r.name}</span>
          <span style={{ position: 'relative', height: '14px', background: '#1b1b1b' }}>
            <span style={{ position: 'absolute', top: 0, height: '14px', left: `${(r.low / max) * 100}%`, width: `${((r.high - r.low) / max) * 100}%`, background: getTeamColor(r.team) }} />
          </span>
          <span style={{ ...T.label, textAlign: 'right' }}>{r.low}–{r.high}</span>
        </div>
      ))}
    </div>
  );
}

function TitleFigures({ charts, forecast }) {
  const { champion_gap: gap, leader_wins: leaders } = charts;
  return (
    <div style={grid(440, '64px')}>
      <Figure title="Drivers’ titles: the champion’s lead, race by race" note="Amber: rounds where the eventual champion was behind."><LeadGrid seasons={gap.data.drivers} name={lastName} /></Figure>
      <Figure title="Constructors’ titles: the same picture"><LeadGrid seasons={gap.data.constructors} name={teamName} /></Figure>
      <Figure wide title="Does the early leader win?" note="Seasons in which the leader at that point won the title.">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '24px' }}>
          <LeaderDots title="Drivers" rows={leaders.data.drivers} />
          <LeaderDots title="Constructors" rows={leaders.data.constructors} />
        </div>
      </Figure>
      {forecast.races_remaining > 0 && (
        <Figure wide title={`Where ${forecast.season} could end up`} note="80% of simulated seasons end in these ranges.">
          <div style={grid(320, '24px 40px')}>
            <PointRanges title="Drivers" rows={forecast.drivers.slice(0, 6).map((r) => ({ ...r, name: lastName(r.driver_name), team: r.constructor_name }))} />
            <PointRanges title="Constructors" rows={forecast.constructors.slice(0, 4).map((r) => ({ ...r, name: teamName(r.constructor_name), team: r.constructor_name }))} />
          </div>
        </Figure>
      )}
    </div>
  );
}

/* ── Test on past races ── */
function CheckTable({ check }) {
  const against = (ours, simple) => <><span style={{ ...bold, fontSize: '20px' }}>{ours}</span> <span style={{ color: '#c0c0c0' }}>against {simple}</span></>;
  const value = (part, key) => against(part.model[key].value.toFixed(2), part.baseline[key].value.toFixed(2));
  return (
    <div style={{ overflowX: 'auto' }}>
      <DataTable minWidth="680px"
        cols={[{ label: 'Past races', header: true, width: '28%', style: { fontWeight: 600 } }, ...['Podium drivers, of 3', 'Exact places, of 3', 'Chance given to the real result'].map((label) => ({ label, width: '24%' }))]}
        rows={[check, ...check.periods].map((part) => ({
          key: years(part.seasons),
          cells: [`${years(part.seasons)}, ${part.races} races`, value(part, 'drivers'), value(part, 'exact'), against(pct(part.model.typical_chance), pct(part.baseline.typical_chance))],
        }))} />
    </div>
  );
}

function checkSummary(check) {
  const sides = checkSides(check);
  const names = { chances: 'the chances', drivers: 'the podium drivers named', exact: 'the exact places' };
  const those = (side) => Object.keys(names).filter((k) => sides[k] === side).map((k) => names[k]);
  const [better, worse, unclear] = [those(1), those(-1), those(0)];
  const parts = [
    better.length && `${unclear.length || worse.length ? 'only ' : ''}${better.join(' and ')} are clearly better`,
    worse.length && `${worse.join(' and ')} are clearly worse`,
    !better.length && !worse.length && 'no difference is clear',
  ].filter(Boolean);
  return `Over all ${check.races} races, ${parts.join(', and ')}.${unclear.length && unclear.length < 3 ? ` The other ${unclear.length === 1 ? 'difference' : 'differences'} could be luck.` : ''}`;
}

function Inputs({ check }) {
  const rows = check.without.map((r) => ({ label: r.label, ...r.log_loss })).sort((a, b) => b.value - a.value);
  const max = rows[0].value / 0.95;
  const clear = rows.filter((r) => r.low > 0).length;
  const say = (r, i) => (r.low > 0 ? (i === 0 ? 'Matters most' : 'Clearly helps') : r.high < 0 ? 'Better without it' : 'Nothing measurable');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <h3 style={T.sub}>{clear ? `${capital(word(clear))} ${clear === 1 ? 'input does' : 'inputs do'} nearly all the work` : 'No input clearly stands out'}</h3>
      {rows.map((r, i) => (
        <div key={r.label} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '14px', alignItems: 'center' }}>
          <span style={{ color: '#fff' }}>{r.label}</span>
          <span style={{ height: '16px', background: '#1b1b1b' }}><span style={{ display: 'block', height: '16px', width: `${max > 0 ? Math.max(0, r.value / max) * 100 : 0}%`, background: RED }} /></span>
          <span style={{ color: '#c4c4c4' }}>{say(r, i)}</span>
        </div>
      ))}
      <p style={T.small}>How much worse the model gets without each input.</p>
    </div>
  );
}

/* ── How it works ── */
const STEPS = [
  ['Before qualifying', 'Predict the qualifying order. It locks before the first qualifying session.'],
  ['After qualifying', 'Compare with the real order. Then give every driver a chance of 1st, 2nd and 3rd.'],
  ['Race start', 'The podium prediction locks and is never edited.'],
  ['After the race', 'Score the model against the top three qualifiers. Add the result, retrain, and predict the next race.'],
];

function answer(check) {
  const { chances, drivers } = checkSides(check);
  const first = { 1: 'gives the real podium better chances', 0: 'isn’t proven to give the real podium better chances', '-1': 'gives the real podium worse chances' }[chances];
  const second = { 1: 'names more podium drivers', 0: 'isn’t proven to name more podium drivers', '-1': 'names fewer podium drivers' }[drivers];
  const verdict = check.answer.sentence.split(':')[0]; // "Yes", "Partly", "Not clearly" or "No"
  return `${verdict}. It ${first}, ${pct(check.model.typical_chance)} against ${pct(check.baseline.typical_chance)}, ${(chances > 0) === (drivers > 0) ? 'and' : 'but'} ${second}.`;
}

function limits(check, eda, forecast) {
  const [early, late] = check.periods;
  const gain = (p) => -p.difference.log_loss.value;
  return [
    `All ${years(eda.seasons)} races were used to build the model, so ${forecast.season} is the only fair test.`,
    early && late && gain(late) < gain(early) && `The gain was smaller in ${years(late.seasons)} than in ${years(early.seasons)}.`,
    'Predictions use the qualifying order. Grid penalties, weather and tyres are not included.',
    'One champion per title a year can’t prove the title chances right or wrong.',
  ].filter(Boolean);
}

/* ── Main ── */
export function Explore() {
  const { data: check, error: noCheck } = useApi('/api/podium-check');
  const { data: eda, error: noEda } = useApi('/api/eda');
  const { data: forecast, error: noForecast } = useApi('/api/title-forecast');
  const ready = Boolean(check && eda && forecast);
  useArrival(ready);

  const main = { ...T.wrap, padding: '36px 24px 72px', display: 'flex', flexDirection: 'column', gap: '128px', minHeight: '100vh' };
  if (!ready) return <main style={main}><p style={T.lead}>{noCheck || noEda || noForecast ? 'The data could not be loaded. Try again later.' : 'Loading…'}</p></main>;
  return (
    <main style={main}>
      <section style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
        <h1 style={{ ...T.xl, maxWidth: '1040px' }}>Can a model predict the F1 podium better than qualifying alone?</h1>
        <p style={{ fontSize: '20px', maxWidth: '780px' }}>{answer(check)}</p>
        <nav aria-label="On this page" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 24px' }}>
          {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} style={{ padding: '10px 0' }}>{label}</a>)}
        </nav>
      </section>
      <Section id="podium" title="What decides a podium" sub={`All ${eda.races} races, ${eda.seasons[0]} to ${eda.seasons.at(-1)}`}><PodiumFigures charts={eda.charts} /></Section>
      <Section id="titles" title="How titles are won" sub={`${capital(word(eda.seasons.length))} seasons, official points including sprints`}><TitleFigures charts={eda.charts} forecast={forecast} /></Section>
      <Section id="check" title="Test on past races" sub="Each race was predicted using only the races before it. The model is in bold, qualifying alone beside it.">
        <CheckTable check={check} />
        <p style={T.small}>{checkSummary(check)}</p>
        <Inputs check={check} />
      </Section>
      <Section id="how" title="How it works">
        <ol style={{ listStyle: 'none', ...grid(250, '12px') }}>
          {STEPS.map(([when, what]) => <li key={when}><div style={{ ...bold, fontSize: '20px', marginBottom: '6px' }}>{when}</div><div style={{ color: '#c4c4c4' }}>{what}</div></li>)}
        </ol>
      </Section>
      <Section id="limits" title="Limits">
        <ul style={{ listStyle: 'disc', paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '760px' }}>
          {limits(check, eda, forecast).map((text) => <li key={text}>{text}</li>)}
        </ul>
      </Section>
    </main>
  );
}
