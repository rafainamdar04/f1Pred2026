import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useCountdown } from '../hooks/useCountdown';
import { getTeamColor, getTeamAbbr } from '../constants/teamColors';
import { S, DISPLAY } from '../constants/styles';
import { Eyebrow, ForecastPanel, Pending, PodiumCards, SectionHeader, Table } from '../components/ui';
import { TitleLines } from '../components/charts';
import { fmtTime, gp, pct, whenPodiumPrediction, whenQualifyingPrediction } from '../utils/format';

/* ── Countdown panel ── */
const TZ_OPTIONS = [
  { label: 'UTC +00:00', offset: 0 },
  { label: 'CET +01:00', offset: 1 },
  { label: 'IST +05:30', offset: 5.5 },
  { label: 'JST +09:00', offset: 9 },
  { label: 'AEST +10:00', offset: 10 },
  { label: 'EDT −04:00', offset: -4 },
  { label: 'PDT −07:00', offset: -7 },
];

function CountdownPanel({ raceStartUtc }) {
  const [tzOffset, setTzOffset] = useState(0);
  const t = useCountdown(raceStartUtc);

  const localTime = (() => {
    if (!raceStartUtc) return '-';
    const d = new Date(new Date(raceStartUtc).getTime() + tzOffset * 3600000);
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()} · ${String(d.getUTCHours()).padStart(2,'0')}:${String(d.getUTCMinutes()).padStart(2,'0')}`;
  })();

  const selectedTzLabel = TZ_OPTIONS.find(o => o.offset === tzOffset)?.label ?? 'UTC +00:00';
  const pad = (n) => String(Math.max(0, n)).padStart(2, '0');
  const started = raceStartUtc && new Date(raceStartUtc).getTime() <= Date.now();
  const blocks = [
    { val: t ? t.days : '--', unit: 'Days' },
    { val: t ? pad(t.hours) : '--', unit: 'Hrs' },
    { val: t ? pad(t.minutes) : '--', unit: 'Min' },
    { val: t ? pad(t.seconds) : '--', unit: 'Sec' },
  ];

  return (
    <div style={{
      background: '#101010', border: '1px solid rgba(255,255,255,.055)',
      borderTop: '2px solid #E10600', borderRadius: '3px', padding: '28px 24px 24px',
    }}>
      <div style={{ ...S.label, marginBottom: '20px' }}>Race countdown</div>
      {started ? (
        <div style={{ ...S.panelTitle, fontSize: '22px', marginBottom: '20px' }}>Under way, or waiting for the result</div>
      ) : (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', marginBottom: '20px' }}>
        {blocks.map(b => (
          <div key={b.unit} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
            <div style={{
              fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900,
              fontSize: '40px', lineHeight: 1, color: '#fff',
              background: '#0c0c0c', border: '1px solid rgba(255,255,255,.055)',
              borderRadius: '2px', width: '100%', textAlign: 'center',
              padding: '8px 4px', letterSpacing: '-1px',
            }}>{b.val}</div>
            <div style={{ fontSize: '7px', letterSpacing: '2px', textTransform: 'uppercase', color: '#888' }}>{b.unit}</div>
          </div>
        ))}
      </div>
      )}
      <div style={{ paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,.055)' }}>
        <div style={S.label}>Race start · {selectedTzLabel}</div>
        <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '14px', color: '#dedede', marginTop: '4px' }}>{localTime}</div>
        <select
          value={tzOffset}
          onChange={e => setTzOffset(parseFloat(e.target.value))}
          style={{
            width: '100%', marginTop: '14px', padding: '8px 10px',
            background: '#141414', border: '1px solid rgba(255,255,255,.10)',
            color: '#888', fontFamily: "'DM Mono', monospace", fontSize: '11px',
            borderRadius: '2px', cursor: 'pointer', outline: 'none', appearance: 'none',
          }}
        >
          {TZ_OPTIONS.map(o => (
            <option key={o.label} value={o.offset}>{o.label}</option>
          ))}
        </select>
      </div>
    </div>
  );
}

/* ── WDC row ── */
function DriverRow({ driver, rank, maxPts }) {
  const tc = getTeamColor(driver.constructor_name);
  const fillPct = maxPts > 0 ? (driver.points / maxPts) * 70 : 0;
  const posClass = rank === 1 ? '#E10600' : rank <= 3 ? '#dedede' : '#666';
  return (
    <div style={{
      display: 'grid', gridTemplateColumns: '34px 3px 1fr 60px',
      gap: '10px', alignItems: 'center',
      padding: '9px 18px 9px 14px',
      borderBottom: '1px solid rgba(255,255,255,.02)',
      position: 'relative', overflow: 'hidden',
      transition: 'background .16s',
    }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${fillPct}%`, background: tc, opacity: .045, transition: 'width 1.2s cubic-bezier(.16,1,.3,1)' }} />
      <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: '16px', color: posClass, textAlign: 'center', position: 'relative' }}>{rank}</div>
      <div style={{ height: '26px', background: tc, borderRadius: '1px', flexShrink: 0 }} />
      <div style={{ minWidth: 0, position: 'relative' }}>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '15px', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {driver.driver_name || driver.driver_id?.toUpperCase()}
        </div>
        <div style={{ fontSize: '9px', color: '#888', marginTop: '1px' }}>{driver.constructor_name}</div>
      </div>
      <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: '18px', color: '#fff', textAlign: 'right', lineHeight: 1, position: 'relative' }}>
        {driver.points}
        <small style={{ display: 'block', fontFamily: "'DM Sans', sans-serif", fontSize: '7px', fontWeight: 400, color: '#888', letterSpacing: '1px', marginTop: '2px' }}>PTS</small>
      </div>
    </div>
  );
}

/* ── WCC row ── */
function ConstructorRow({ team, rank, maxPts }) {
  const tc = getTeamColor(team.constructor_name);
  const abbr = getTeamAbbr(team.constructor_name);
  const fillPct = maxPts > 0 ? (team.points / maxPts) * 45 : 0;
  const barFill = maxPts > 0 ? (team.points / maxPts) * 100 : 0;
  const posClass = rank === 1 ? '#E10600' : rank <= 3 ? '#dedede' : '#666';
  return (
    <div style={{
      display: 'grid', gridTemplateColumns: '34px 1fr 60px',
      gap: '10px', alignItems: 'center',
      padding: '11px 18px 11px 14px',
      borderBottom: '1px solid rgba(255,255,255,.02)',
      position: 'relative', overflow: 'hidden',
    }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${fillPct}%`, background: tc, opacity: .055, transition: 'width 1.3s cubic-bezier(.16,1,.3,1)' }} />
      <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: '16px', color: posClass, textAlign: 'center', position: 'relative' }}>{rank}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, position: 'relative' }}>
        <div style={{ width: '30px', height: '30px', borderRadius: '2px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: tc, fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: '9px', color: '#fff', letterSpacing: '.3px' }}>{abbr}</div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '15px', color: '#fff' }}>{team.constructor_name}</div>
          <div style={{ height: '1px', background: 'rgba(255,255,255,.055)', marginTop: '5px', overflow: 'hidden' }}>
            <div style={{ height: '100%', background: tc, width: `${barFill}%`, transition: 'width 1.4s cubic-bezier(.16,1,.3,1)' }} />
          </div>
        </div>
      </div>
      <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: '18px', color: '#fff', textAlign: 'right', lineHeight: 1, position: 'relative' }}>
        {team.points}
        <small style={{ display: 'block', fontFamily: "'DM Sans', sans-serif", fontSize: '7px', fontWeight: 400, color: '#888', letterSpacing: '1px', marginTop: '2px' }}>PTS</small>
      </div>
    </div>
  );
}

/* ── Next race ── */
function NextRace({ race }) {
  const { data: podium } = useApi(race.podium_predicted ? `/api/predictions/${race.round}/podium` : null);
  const { data: qualifying } = useApi(race.qualifying_predicted && !race.podium_predicted ? `/api/predictions/${race.round}/qualifying` : null);
  const team = Object.fromEntries((podium?.rows ?? []).map((r) => [r.driver_id, r]));
  return (
    <section style={{ marginBottom: '72px' }}>
      <SectionHeader eyebrow={`Round ${race.round} · next race`} title={race.name} meta={<Link to={`/race/${race.round}`} style={{ color: '#dedede', textDecoration: 'underline' }}>Full prediction</Link>} />
      <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', gap: '24px', alignItems: 'start' }}>
        <div>
          {podium ? (
            <>
              <div style={{ ...S.label, marginBottom: '10px' }}>Predicted podium</div>
              <PodiumCards items={podium.model_podium.map((id, i) => ({ driver_id: id, constructor_id: team[id].constructor_id, note: `${pct(team[id][['first', 'second', 'third'][i]])} for P${i + 1}` }))} />
              <p style={{ ...S.text, fontSize: '12px', marginTop: '12px' }}>Made after qualifying. Frozen when the race starts on {fmtTime(race.race_start_utc)}.</p>
            </>
          ) : qualifying ? (
            <>
              <div style={{ ...S.label, marginBottom: '10px' }}>Predicted qualifying, top three</div>
              <PodiumCards items={qualifying.rows.slice(0, 3)} />
              <p style={{ ...S.text, fontSize: '12px', marginTop: '12px' }}><b style={{ color: '#dedede', fontWeight: 600 }}>Podium prediction:</b> {whenPodiumPrediction(race)}</p>
            </>
          ) : !race.podium_predicted && !race.qualifying_predicted && (
            <Pending title="No prediction yet">
              <p>Qualifying: {whenQualifyingPrediction(race)}</p>
              <p>Podium: {whenPodiumPrediction(race)}</p>
            </Pending>
          )}
        </div>
        <CountdownPanel raceStartUtc={race.race_start_utc} />
      </div>
    </section>
  );
}

/* ── This season: model against qualifying ── */
function Score({ score }) {
  const { average, closer } = score;
  const show = (key) => [average.model[key].toFixed(2), average.qualifying[key].toFixed(2)];
  return (
    <section style={{ marginBottom: '72px' }}>
      <SectionHeader eyebrow={`${score.season} score`} title="Model vs Qualifying" meta="Updated after every race" />
      <div style={{ ...S.panel, padding: '24px', marginBottom: average ? '12px' : 0 }}>
        <div style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 'clamp(28px, 3.4vw, 44px)', color: '#fff', lineHeight: 1, marginBottom: '10px' }}>{score.message}</div>
        <p style={S.text}>
          {score.answer ?? 'After each race, the podium predicted by the model and the top three qualifiers are both scored against the real podium.'}
          {closer && ` The model's podium was closer in ${closer.model}, qualifying in ${closer.qualifying}, and they were level in ${closer.level}.`}
          {score.missed.length > 0 && ` Not scored, because no prediction was made in time: round ${score.missed.join(', ')}.`}
        </p>
      </div>
      {average && (
        <Table head={['Average per race', 'Model', 'Qualifying']} rows={[
          ['Podium drivers correct, of 3', ...show('drivers')],
          ['Exact positions correct, of 3', ...show('exact')],
          ['Log loss (lower is better)', ...show('log_loss')],
        ]} />
      )}
    </section>
  );
}

/* ── Main ── */
export function Home() {
  const { data: calendar } = useApi('/api/calendar');
  const { data: check } = useApi('/api/podium-check');
  const { data: score } = useApi('/api/podium-score');
  const { data: standings } = useApi('/api/standings');
  const { data: status } = useApi('/api/status');
  const { data: forecast } = useApi('/api/title-forecast');
  const { data: history } = useApi('/api/title-history');

  const race = calendar?.races?.find((r) => r.round === calendar.next_round);
  const started = standings?.drivers?.some((d) => d.points > 0);
  const after = status?.rounds_completed ? `After round ${status.rounds_completed}` : null;
  const boards = forecast && [['Drivers', 'drivers', 'driver_name', 'driver_id'], ['Constructors', 'constructors', 'constructor_name', 'constructor_id']];

  return (
    <div className="m-wrap" style={S.wrap}>
      {/* ── The question ── */}
      <section style={{ padding: '64px 0 56px' }}>
        <Eyebrow>The question</Eyebrow>
        <h1 style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 'clamp(34px, 5vw, 64px)', lineHeight: .98, letterSpacing: '-1px', color: '#fff', maxWidth: '900px', marginBottom: '20px' }}>
          Can a model predict the F1 podium better than qualifying positions alone?
        </h1>
        {check?.answer && (
          <p style={{ ...S.text, fontSize: '14px' }}>
            <b style={{ color: '#fff', fontWeight: 600 }}>{check.answer.sentence}</b> <Link to="/research" style={{ color: '#dedede', textDecoration: 'underline' }}>See the research</Link>
          </p>
        )}
      </section>

      {race && <NextRace race={race} />}
      {calendar && !race && <Pending title="The season is over">Every race has been run. See the Races page for the results.</Pending>}
      {score && <Score score={score} />}

      {/* ── Standings ── */}
      <section style={{ marginBottom: '72px' }}>
        <SectionHeader eyebrow={`${calendar?.season ?? ''} championship`} title="Standings" meta={after} />
        {standings && !started && <Pending title="No points yet">The {standings.season} standings start after the first race or sprint{race ? `, at ${gp(race.name)}` : ''}.</Pending>}
        {started && (
          <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: '1.15fr .85fr', gap: '16px', alignItems: 'start' }}>
            <div style={S.panel}>
              <div style={S.panelHead}><div style={S.panelTitle}>Drivers</div></div>
              {standings.drivers.map((d, i) => <DriverRow key={d.driver_id} driver={d} rank={i + 1} maxPts={standings.drivers[0].points} />)}
            </div>
            <div style={S.panel}>
              <div style={S.panelHead}><div style={S.panelTitle}>Constructors</div></div>
              {standings.constructors.map((t, i) => <ConstructorRow key={t.constructor_id} team={t} rank={i + 1} maxPts={standings.constructors[0].points} />)}
            </div>
          </div>
        )}
      </section>

      {/* ── Title chances ── */}
      {forecast && (
        <section style={{ marginBottom: '80px' }}>
          <SectionHeader eyebrow={`${forecast.simulations.toLocaleString('en-GB')} simulated seasons`} title="Title Chances" meta={`${forecast.races_remaining} races to go · form through ${gp(forecast.form_through)}`} />
          <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '16px', alignItems: 'start' }}>
            {boards.map(([title, board, nameKey, idKey]) => (
              <ForecastPanel key={board} title={title} rows={forecast[board].slice(0, 10)} nameKey={nameKey} idKey={idKey} tooClose={forecast.verdict[board].too_close} />
            ))}
            {history?.rounds.length > 1 && boards.map(([title, board, nameKey, idKey]) => (
              <TitleLines key={`${board}-lines`} title={`${title}: how the chances changed`} board={board} rounds={history.rounds}
                entries={forecast[board].slice(0, 5).map((r) => ({ id: r[idKey], name: board === 'drivers' ? r[nameKey].split(' ').pop() : r[nameKey].replace(' Racing', '').replace(' F1 Team', ''), team: r.constructor_name }))} />
            ))}
          </div>
          <p style={{ ...S.text, fontSize: '12px', marginTop: '14px' }}>
            Points are the range that covers 80% of simulated seasons.
            {!(history?.rounds.length > 1) && ' A line showing how the chances change appears here after the first race.'}
          </p>
        </section>
      )}
    </div>
  );
}
