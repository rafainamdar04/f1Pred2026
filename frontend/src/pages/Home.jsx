import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useCountdown } from '../hooks/useCountdown';
import { useCountUp } from '../hooks/useCountUp';
import { getTeamColor, getTeamAbbr } from '../constants/teamColors';
import { getDriverImage } from '../constants/drivers';

const S = {
  wrap: { maxWidth: '1180px', margin: '0 auto', padding: '0 48px' },
  label: { fontSize: '9px', fontWeight: 600, letterSpacing: '3px', textTransform: 'uppercase', color: '#444' },
  chip: (variant) => ({
    display: 'inline-flex', alignItems: 'center', gap: '5px',
    fontSize: '9px', fontWeight: 600, letterSpacing: '2px', textTransform: 'uppercase',
    padding: '3px 8px', borderRadius: '2px',
    ...(variant === 'red'   ? { background: 'rgba(225,6,0,.1)',     color: '#E10600', border: '1px solid rgba(225,6,0,.2)' } :
       variant === 'muted' ? { background: 'rgba(255,255,255,.04)', color: '#444',    border: '1px solid rgba(255,255,255,.055)' } :
                             { background: 'rgba(52,208,88,.08)',   color: '#34d058', border: '1px solid rgba(52,208,88,.2)' }),
  }),
  panel: {
    background: '#0c0c0c', border: '1px solid rgba(255,255,255,.055)', borderRadius: '3px', overflow: 'hidden',
  },
  panelHead: {
    padding: '14px 20px', borderBottom: '1px solid rgba(255,255,255,.055)',
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
  },
};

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
            <div style={{ fontSize: '7px', letterSpacing: '2px', textTransform: 'uppercase', color: '#444' }}>{b.unit}</div>
          </div>
        ))}
      </div>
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

/* ── Last race podium strip ── */
function PodiumStrip({ results }) {
  const races = results?.races ?? [];
  const lastRace = [...races].reverse().find(r => r.podium?.length >= 3);
  if (!lastRace) return null;

  const p1 = lastRace.podium[0];
  const p2 = lastRace.podium[1];
  const p3 = lastRace.podium[2];
  const gpShort = lastRace.name?.replace(' Grand Prix', ' GP') ?? 'Last Race';

  const Cell = ({ driver, place, center }) => {
    if (!driver) return null;
    const tc = getTeamColor(driver.constructor_name || driver.constructor_id || '');
    const lastName = (driver.driver_name || driver.driver_id || '').split(' ').pop();
    const imgSrc = getDriverImage(driver.driver_id);
    return (
      <div style={{
        flex: center ? '1.25' : '1',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        padding: center ? '18px 20px 14px' : '14px 16px 12px',
        background: center ? 'rgba(225,6,0,.04)' : '#0e0e0e',
        borderTop: center ? '2px solid #E10600' : '2px solid rgba(255,255,255,.04)',
        borderRadius: '2px',
      }}>
        <div style={{ fontSize: '9px', fontWeight: 700, letterSpacing: '2px', color: center ? '#E10600' : '#444', marginBottom: '10px' }}>
          P{place}
        </div>
        <div style={{
          width: '44px', height: '44px', borderRadius: '50%', overflow: 'hidden',
          background: `${tc}22`, border: `1.5px solid ${tc}44`, marginBottom: '10px', flexShrink: 0,
        }}>
          {imgSrc ? (
            <img src={imgSrc} alt={driver.driver_name}
              style={{ width: '110%', height: '140%', objectFit: 'cover', objectPosition: 'top center', marginLeft: '-5%', marginTop: '-8%' }}
              onError={e => { e.currentTarget.parentElement.style.background = `${tc}33`; e.currentTarget.style.display = 'none'; }}
            />
          ) : null}
        </div>
        <div style={{
          fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900,
          fontSize: center ? '17px' : '14px', color: '#fff', letterSpacing: '-.3px', textAlign: 'center',
        }}>{lastName.toUpperCase()}</div>
        <div style={{ fontSize: '9px', color: '#444', marginTop: '3px', textAlign: 'center' }}>
          {driver.constructor_name || driver.constructor_id}
        </div>
        {driver.points > 0 && (
          <div style={{ marginTop: '6px', fontSize: '10px', fontFamily: "'DM Mono', monospace", color: '#555' }}>
            {driver.points} pts
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ marginBottom: '28px' }}>
      <div style={{
        fontSize: '9px', fontWeight: 600, letterSpacing: '3px',
        textTransform: 'uppercase', color: '#444', marginBottom: '12px',
        display: 'flex', alignItems: 'center', gap: '8px',
      }}>
        <span style={{ width: '14px', height: '1px', background: '#E10600', display: 'inline-block' }} />
        Last result · {gpShort}
      </div>
      <div style={{
        display: 'flex', gap: '6px',
        background: 'rgba(255,255,255,.025)', border: '1px solid rgba(255,255,255,.055)',
        borderRadius: '3px', overflow: 'hidden', padding: '6px',
      }}>
        <Cell driver={p2} place={2} center={false} />
        <Cell driver={p1} place={1} center={true} />
        <Cell driver={p3} place={3} center={false} />
      </div>
    </div>
  );
}

/* ── WDC row ── */
function DriverRow({ driver, rank, maxPts }) {
  const tc = getTeamColor(driver.constructor_name);
  const fillPct = maxPts > 0 ? (driver.points / maxPts) * 70 : 0;
  const posClass = rank === 1 ? '#E10600' : rank <= 3 ? '#dedede' : '#444';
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
        <div style={{ fontSize: '9px', color: '#444', marginTop: '1px' }}>{driver.constructor_name}</div>
      </div>
      <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: '18px', color: '#fff', textAlign: 'right', lineHeight: 1, position: 'relative' }}>
        {driver.points}
        <small style={{ display: 'block', fontFamily: "'DM Sans', sans-serif", fontSize: '7px', fontWeight: 400, color: '#444', letterSpacing: '1px', marginTop: '2px' }}>PTS</small>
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
  const posClass = rank === 1 ? '#E10600' : rank <= 3 ? '#dedede' : '#444';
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
        <small style={{ display: 'block', fontFamily: "'DM Sans', sans-serif", fontSize: '7px', fontWeight: 400, color: '#444', letterSpacing: '1px', marginTop: '2px' }}>PTS</small>
      </div>
    </div>
  );
}

/* ── Section header ── */
function SectionHeader({ eyebrow, title, meta }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: '20px' }}>
      <div>
        <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '3px', textTransform: 'uppercase', color: '#444', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ width: '14px', height: '1px', background: '#E10600', display: 'inline-block' }} />
          {eyebrow}
        </div>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 'clamp(24px, 2.5vw, 36px)', color: '#fff', letterSpacing: '-.5px', lineHeight: 1 }}>{title}</div>
      </div>
      {meta && <div style={{ fontSize: '10px', color: '#444', textAlign: 'right', lineHeight: 1.8, fontFamily: "'DM Mono', monospace" }}>{meta}</div>}
    </div>
  );
}

/* ── Title forecast ── */
function ForecastPanel({ title, rows, nameKey, idKey, tooClose }) {
  const top = rows[0]?.chance || 1;
  return (
    <div style={S.panel}>
      <div style={S.panelHead}>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: '16px', color: '#fff' }}>{title}</div>
        <span style={S.chip(tooClose ? 'red' : 'muted')}>{tooClose ? 'Too close to call' : 'Chance of title'}</span>
      </div>
      {rows.map((r, i) => {
        const tc = getTeamColor(r.constructor_name);
        const pct = r.chance * 100;
        return (
          <div key={r[idKey]} style={{
            display: 'grid', gridTemplateColumns: '34px 1fr 64px', gap: '10px', alignItems: 'center',
            padding: '11px 18px 11px 14px', borderBottom: '1px solid rgba(255,255,255,.02)',
          }}>
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: '16px', color: i === 0 ? '#E10600' : i < 3 ? '#dedede' : '#444', textAlign: 'center' }}>{i + 1}</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '10px' }}>
                <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '15px', color: '#fff' }}>{r[nameKey]}</span>
                <span style={{ fontSize: '10px', color: '#888', fontFamily: "'DM Mono', monospace", whiteSpace: 'nowrap' }}>{r.low}–{r.high} pts</span>
              </div>
              <div style={{ height: '2px', background: 'rgba(255,255,255,.055)', marginTop: '6px', overflow: 'hidden' }}>
                <div style={{ height: '100%', background: tc, width: `${(r.chance / top) * 100}%`, transition: 'width 1.4s cubic-bezier(.16,1,.3,1)' }} />
              </div>
            </div>
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: '18px', color: '#fff', textAlign: 'right' }}>
              {r.chance === 0 ? '0%' : pct < 1 ? '<1%' : pct > 99 && pct < 100 ? '>99%' : `${pct.toFixed(0)}%`}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ── Main ── */
export function Home() {
  const navigate = useNavigate();
  const { data: nextPred } = useApi('/api/predictions/next/postquali');
  const { data: prePred } = useApi('/api/predictions/next/prequali');
  const { data: calendar } = useApi('/api/calendar');
  const { data: metrics } = useApi('/api/metrics');
  const { data: driverStandings } = useApi('/api/standings/drivers');
  const { data: constructorStandings } = useApi('/api/standings/constructors');
  const { data: status } = useApi('/api/status');
  const { data: raceResults } = useApi('/api/race-results');
  const { data: forecast } = useApi('/api/title-forecast');
  const { data: seasons } = useApi('/api/seasons');
  // before the first race, the standings panel shows last season's final table instead of zeros
  const lastSeason = status && !(status.rounds_completed > 0) ? seasons?.past?.[0] : null;
  const { data: pastDrivers } = useApi(lastSeason ? `/api/${lastSeason}/standings/drivers` : null);
  const { data: pastTeams } = useApi(lastSeason ? `/api/${lastSeason}/standings/constructors` : null);

  const predictions = nextPred || prePred;
  const round = predictions?.round;
  const raceName = predictions?.race_name || '';
  const gpName = raceName.replace(' Grand Prix', '');
  const modelPick = predictions?.rows?.[0];
  const alpha = predictions?.alpha ?? 0;
  const createdAt = predictions?.created_at ?? null;

  const race = calendar?.races?.find(r => r.round === round);
  const raceDate = race?.date || null;

  const roundsComplete = status?.rounds_completed ?? 0;
  const hitRate = metrics?.overall?.prequali?.top3_hit ?? null;
  const topDriver = driverStandings?.drivers?.find(d => d.points > 0);
  const topTeam = constructorStandings?.constructors?.find(t => t.points > 0);
  const drivers = (lastSeason ? pastDrivers : driverStandings)?.drivers || [];
  const constructors = (lastSeason ? pastTeams : constructorStandings)?.constructors || [];
  const standingsTag = lastSeason ? `${lastSeason} final` : `R${roundsComplete}`;
  const maxDrvPts = drivers[0]?.points || 1;
  const maxTeamPts = constructors[0]?.points || 1;
  const p2Gap = drivers.length >= 2 ? (drivers[0]?.points ?? 0) - (drivers[1]?.points ?? 0) : null;

  // Animated stat counters
  const animRounds = useCountUp(roundsComplete);
  const animLeaderPts = useCountUp(topDriver?.points ?? 0);
  const animTeamPts = useCountUp(topTeam?.points ?? 0);
  const animHitPct = useCountUp(hitRate != null ? Math.round(hitRate * 100) : 0);

  // boxes without a value yet are left out: no leaders before the first race
  const statBoxes = [
    roundsComplete > 0
      ? { val: animRounds, lbl: 'Races complete' }
      : { val: calendar?.races?.length ?? 0, lbl: `Races in ${calendar?.season ?? 'the'} season` },
    topDriver && { val: `${animLeaderPts}`, lbl: `${topDriver.driver_name || topDriver.driver_id} pts`, color: '#27F4D2' },
    topTeam && { val: `${animTeamPts}`, lbl: `${topTeam.constructor_name} WCC` },
    hitRate !== null && { val: `${animHitPct}%`, lbl: metrics?.source === 'backtest' ? 'Backtest top-3 rate' : 'Model top-3 rate', color: '#F59E0B' },
  ].filter(Boolean);

  const formatDate = (d) => {
    if (!d) return '-';
    const dt = new Date(d);
    return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const formatRelative = (value) => {
    if (!value) return 'unknown';
    const then = new Date(value).getTime();
    if (Number.isNaN(then)) return 'unknown';
    const diffMinutes = Math.max(0, Math.floor((Date.now() - then) / 60000));
    if (diffMinutes < 1) return 'just now';
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const hours = Math.floor(diffMinutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  const modelPickTc = modelPick ? getTeamColor(modelPick.constructor_id || '') : null;
  const modelPickImg = modelPick ? getDriverImage(modelPick.driver_id) : null;

  return (
    <div style={S.wrap}>
      {/* ── Hero ── */}
      <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: '64px', padding: '72px 0 64px', alignItems: 'start' }}>
        {/* Left */}
        <div>
          <div style={{ fontSize: '10px', fontWeight: 500, letterSpacing: '4px', color: '#444', textTransform: 'uppercase', marginBottom: '18px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ width: '24px', height: '1px', background: '#E10600', display: 'inline-block' }} />
            Round {String(round || '?').padStart(2, '0')} &nbsp;·&nbsp; {race?.short || '...'}
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
            <span style={S.chip('red')}>Next Race</span>
            <span style={S.chip('muted')}>{race?.short || 'TBC'}</span>
          </div>

          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 'clamp(56px, 7vw, 96px)', lineHeight: .92, letterSpacing: '-3px', color: '#fff', marginBottom: '20px' }}>
            {gpName || 'Formula 1'}<br />Grand Prix
          </div>

          <div style={{ fontSize: '12px', color: '#888', marginBottom: '32px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            {race?.name || (calendar ? `${calendar.season} Season` : '')}
          </div>

          {/* Stat items */}
          <div style={{ display: 'flex', gap: '32px', flexWrap: 'wrap' }}>
            {/* Race date */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '17px', color: '#dedede' }}>{formatDate(raceDate)}</div>
              <div style={{ fontSize: '9px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#444' }}>Race Date</div>
            </div>

            {/* Model pick with avatar */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {modelPickImg && (
                  <div style={{
                    width: '28px', height: '28px', borderRadius: '50%', overflow: 'hidden', flexShrink: 0,
                    background: `${modelPickTc}22`, border: `1.5px solid ${modelPickTc}55`,
                  }}>
                    <img src={modelPickImg} alt={modelPick?.driver_id}
                      style={{ width: '110%', height: '140%', objectFit: 'cover', objectPosition: 'top center', marginLeft: '-5%', marginTop: '-8%' }}
                      onError={e => { e.currentTarget.parentElement.style.display = 'none'; }}
                    />
                  </div>
                )}
                <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '17px', color: '#27F4D2' }}>
                  {modelPick ? modelPick.driver_id.split('_').pop().toUpperCase() : '-'}
                </div>
              </div>
              <div style={{ fontSize: '9px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#444' }}>Model's pick · P1</div>
            </div>

            {/* Alpha: only the post-qualifying model uses qualifying */}
            {nextPred && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '17px', color: '#dedede' }}>{`${(alpha * 100).toFixed(0)}%`}</div>
                <div style={{ fontSize: '9px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#444' }}>Qualifying weight</div>
              </div>
            )}

            {/* Freshness */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '17px', color: '#dedede' }}>{formatRelative(createdAt)}</div>
              <div style={{ fontSize: '9px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#444' }}>Prediction freshness</div>
            </div>
          </div>
        </div>

        {/* Right: Countdown */}
        <CountdownPanel raceStartUtc={race?.race_start_utc ?? (raceDate ? `${raceDate}T14:00:00Z` : null)} />
      </div>

      {/* ── Last race podium strip ── */}
      <PodiumStrip results={raceResults} />

      {/* ── Stats row ── */}
      <div className="m-two" style={{
        display: 'grid', gridTemplateColumns: `repeat(${statBoxes.length}, 1fr)`,
        gap: '1px', background: 'rgba(255,255,255,.055)',
        border: '1px solid rgba(255,255,255,.055)', borderRadius: '3px',
        overflow: 'hidden', marginBottom: '80px',
      }}>
        {statBoxes.map(s => (
          <div key={s.lbl} style={{ background: '#0c0c0c', padding: '22px 24px' }}>
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: '36px', color: s.color || '#fff', lineHeight: 1, letterSpacing: '-1px', marginBottom: '6px' }}>{s.val}</div>
            <div style={{ fontSize: '9px', letterSpacing: '2px', textTransform: 'uppercase', color: '#444' }}>{s.lbl}</div>
          </div>
        ))}
      </div>

      {/* ── Championship Standings ── */}
      <SectionHeader
        eyebrow="FIA Formula One"
        title="Championship Standings"
        meta={lastSeason ? `${lastSeason} final standings · ${seasons.current} starts soon` : roundsComplete ? `After R${roundsComplete}` : 'Pre-season'}
      />

      <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: '1.15fr .85fr', gap: '16px', marginBottom: '80px' }}>
        {/* WDC */}
        <div style={S.panel}>
          <div style={S.panelHead}>
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: '16px', color: '#fff' }}>Drivers</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {p2Gap !== null && p2Gap > 0 && (
                <span style={{ fontSize: '10px', color: '#27F4D2', fontFamily: "'DM Mono', monospace" }}>
                  +{p2Gap} lead
                </span>
              )}
              <span style={S.chip('muted')}>WDC · {standingsTag}</span>
            </div>
          </div>
          {drivers.length === 0 ? (
            <div style={{ padding: '24px', fontSize: '12px', color: '#444' }}>Loading standings…</div>
          ) : (
            drivers.map((d, i) => <DriverRow key={d.driver_id || i} driver={d} rank={i + 1} maxPts={maxDrvPts} />)
          )}
        </div>

        {/* WCC */}
        <div style={S.panel}>
          <div style={S.panelHead}>
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: '16px', color: '#fff' }}>Constructors</div>
            <span style={S.chip('muted')}>WCC · {standingsTag}</span>
          </div>
          {constructors.length === 0 ? (
            <div style={{ padding: '24px', fontSize: '12px', color: '#444' }}>Loading standings…</div>
          ) : (
            constructors.map((t, i) => <ConstructorRow key={t.constructor_id || i} team={t} rank={i + 1} maxPts={maxTeamPts} />)
          )}
        </div>
      </div>

      {/* ── Title forecast ── */}
      {forecast && (
        <>
          <SectionHeader
            eyebrow="If the season ran 20,000 times"
            title="Title Forecast"
            meta={`${forecast.races_remaining} races to go · form through ${forecast.form_through.replace('Grand Prix', 'GP')}`}
          />
          <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: '1.15fr .85fr', gap: '16px', alignItems: 'start', marginBottom: '14px' }}>
            <ForecastPanel title="Drivers" rows={forecast.drivers.slice(0, 10)} nameKey="driver_name" idKey="driver_id" tooClose={forecast.verdict?.drivers?.too_close} />
            <ForecastPanel title="Constructors" rows={forecast.constructors.slice(0, 10)} nameKey="constructor_name" idKey="constructor_id" tooClose={forecast.verdict?.constructors?.too_close} />
          </div>
          <div style={{ fontSize: '10px', color: '#888', marginBottom: '80px' }}>
            Points shown are the range that covers 80% of simulated seasons. Updated after every race.
          </div>
        </>
      )}
    </div>
  );
}
