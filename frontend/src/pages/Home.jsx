import { Link, useParams } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useArrival } from '../hooks/useArrival';
import { getTeamColor } from '../constants/teamColors';
import { RED, T } from '../constants/styles';
import { Countdown } from '../components/Countdown';
import { DataTable, Named } from '../components/data';
import { RacePicker } from '../components/RacePicker';
import { about, checkSides, lastName, pct, teamName, word } from '../utils/format';

/* ── Championship ── */
const BOARDS = [
  ['Drivers’ championship', 'drivers', 'driver_id', (r) => lastName(r.driver_name)],
  ['Constructors’ championship', 'constructors', 'constructor_id', (r) => teamName(r.constructor_name)],
];

function Championship({ standings, forecast }) {
  const started = standings.drivers.some((d) => d.points > 0);
  const order = forecast.rounds_completed ? `After round ${forecast.rounds_completed}` : started ? 'So far' : 'Pre-season';
  return (
    <div style={{ flex: '1.45 1 560px', minWidth: 0, maxWidth: '100%', display: 'flex', flexWrap: 'wrap', gap: '48px' }}>
      {BOARDS.map(([title, board, id, name]) => {
        const chance = Object.fromEntries(forecast[board].map((r) => [r[id], r.chance]));
        return (
          <div key={board} style={{ flex: '1 1 280px', minWidth: 0 }}>
            <h2 style={{ ...T.sub, marginBottom: '16px' }}>{title}</h2>
            <DataTable
              cols={[{ label: order, header: true }, ...(started ? [{ label: 'Points', right: true, width: '64px' }] : []), { label: 'Title chance', right: true, width: '96px', style: { fontWeight: 600 } }]}
              rows={(started ? standings : forecast)[board].slice(0, 7).map((r) => ({
                key: r[id], cells: [<Named color={getTeamColor(r.constructor_name)}>{name(r)}</Named>, ...(started ? [r.points] : []), chance[r[id]] == null ? '–' : pct(chance[r[id]])],
              }))} />
          </div>
        );
      })}
    </div>
  );
}

/* ── The questions, answered from the latest data ── */
function modelAnswer(check, score) {
  if (score.average) {
    const gap = score.average.model.drivers - score.average.qualifying.drivers;
    const state = gap > 0 ? 'Ahead' : gap < 0 ? 'Behind' : 'Level';
    return `${state} on podium drivers named after ${word(score.races)} ${score.races === 1 ? 'race' : 'races'}. ${score.races < 10 ? 'Too early to tell.' : 'A small gap can still be luck.'}`;
  }
  const { chances, drivers } = checkSides(check);
  const first = { 1: 'gave better chances', 0: 'wasn’t proven to give better chances', '-1': 'gave worse chances' }[chances];
  const second = { 1: 'named more podium drivers', 0: 'wasn’t proven to name more podium drivers', '-1': 'named fewer podium drivers' }[drivers];
  return `On ${check.races} past races it ${first}, ${(chances > 0) === (drivers > 0) ? 'and' : 'but'} ${second}.`;
}

function titleAnswer({ verdict, drivers, races_remaining }) {
  const [first, second] = drivers.map((d) => lastName(d.driver_name));
  if (!races_remaining) return `${first} won the title.`;
  if (verdict.drivers.too_close) return `Too close to call between ${verdict.drivers.leaders.map(lastName).join(' and ')}.`;
  return `${first} is the favourite, with ${second} next.`;
}

function Questions({ eda, check, score, forecast }) {
  const items = [
    ['How much does qualifying decide?', eda && `The top three qualifiers take ${about(eda.charts.qualifiers_on_podium.overall)} of the three podium places.`],
    ['Can a model beat the qualifying order?', check && score && modelAnswer(check, score)],
    ['Who will be champion?', forecast && titleAnswer(forecast)],
  ];
  return (
    <section aria-label="The questions" style={{ ...T.wrap, display: 'flex', flexDirection: 'column', gap: '48px' }}>
      {items.map(([question, answer]) => (
        <div key={question} style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 64px', alignItems: 'baseline' }}>
          <h2 style={{ ...T.m, flex: '1 1 min(100%, 400px)' }}>{question}</h2>
          <p style={{ ...T.lead, flex: '1 1 min(100%, 400px)' }}>{answer}</p>
        </div>
      ))}
      <Link to="/explore" style={{ ...T.label, alignSelf: 'flex-start', background: RED, color: '#fff', fontWeight: 600, fontSize: '20px', textDecoration: 'none', padding: '12px 24px' }}>Explore the data</Link>
    </section>
  );
}

/* ── Main ── */
export function Home({ paused, waiting }) {
  const { round } = useParams();
  const { data: calendar, error } = useApi('/api/calendar');
  const { data: standings } = useApi('/api/standings');
  const { data: forecast } = useApi('/api/title-forecast');
  const { data: check } = useApi('/api/podium-check');
  const { data: score } = useApi('/api/podium-score');
  const { data: eda } = useApi('/api/eda');
  const race = calendar?.races.find((r) => r.round === calendar.next_round);
  // everything above the races has to be in place before scrolling down to them
  useArrival(Boolean(calendar && standings && forecast && check && score && eda), round ? 'races' : undefined);

  return (
    <main style={{ display: 'flex', flexDirection: 'column', gap: '128px', paddingBottom: '96px', minHeight: '100vh' }}>
      <section style={{ ...T.wrap, paddingTop: '48px', display: 'flex', flexWrap: 'wrap', gap: '64px', alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 320px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {race && <Countdown key={race.round} race={race} paused={paused} waiting={waiting} />}
          {calendar && !race && <><h1 style={T.l}>The {calendar.season} season is over</h1><p style={T.lead}>Every race has been run. The results are below.</p></>}
          {error && <><h1 style={T.l}>No data</h1><p style={T.lead}>The race data could not be loaded. Try again later.</p></>}
        </div>
        {standings && forecast && <Championship standings={standings} forecast={forecast} />}
      </section>
      <Questions eda={eda} check={check} score={score} forecast={forecast} />
      {calendar && <RacePicker calendar={calendar} standings={standings} round={Number(round)} />}
    </main>
  );
}
