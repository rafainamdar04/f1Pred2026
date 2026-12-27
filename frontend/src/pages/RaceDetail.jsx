import { useNavigate, useParams, useSearchParams, Navigate } from 'react-router-dom';
import { useState } from 'react';
import { useApi } from '../hooks/useApi';
import { getTeamColor } from '../constants/teamColors';
import { getCircuitSvg } from '../constants/circuits';
import { S, DISPLAY, MONO } from '../constants/styles';
import { Avatar, Eyebrow, Pending } from '../components/ui';
import { fmtDate, pct, surname, whenPodiumPrediction, whenPodiumResult, whenQualifyingPrediction, whenQualifyingResult } from '../utils/format';

/* ── Circuit card ── */
function CircuitCard({ race, selected, status, onClick }) {
  const svg = getCircuitSvg(race.name);
  const isCancelled = status === 'cancelled';
  const isNext = status === 'next';
  const isDone = status === 'done';

  const fmtDate = (d) => {
    if (!d) return '-';
    return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };

  return (
    <div
      onClick={isCancelled ? undefined : onClick}
      style={{
        flex: '0 0 130px', borderRadius: '3px', padding: '14px 12px 12px',
        cursor: isCancelled ? 'default' : 'pointer',
        display: 'flex', flexDirection: 'column', gap: '8px',
        position: 'relative', overflow: 'hidden',
        transition: 'border-color .2s, background .2s',
        opacity: isCancelled ? .25 : isDone ? .75 : 1,
        background: selected ? 'rgba(225,6,0,.04)' : '#101010',
        border: selected ? '1px solid #E10600' : isNext ? '1px solid rgba(225,6,0,.35)' : '1px solid rgba(255,255,255,.055)',
        borderStyle: isCancelled ? 'dashed' : 'solid',
      }}
    >
      <div style={{ width: '100%', height: '54px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {svg ? (
          <svg viewBox={svg.viewBox} width="106" height="54" style={{ overflow: 'visible' }}>
            <path
              d={svg.path}
              fill="none"
              stroke={selected ? '#E10600' : isDone ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.18)'}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ transition: 'stroke .2s' }}
            />
          </svg>
        ) : (
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: '24px', color: selected ? '#E10600' : 'rgba(255,255,255,.18)' }}>
            {race.short}
          </div>
        )}
      </div>
      <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#888' }}>
        {race.short}
      </div>
      <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '13px', color: '#fff', lineHeight: 1.15 }}>
        {race.name.replace(' Grand Prix', '')}
      </div>
      <div style={{ fontSize: '9px', color: '#888' }}>{fmtDate(race.date)}</div>
      <div style={{ marginTop: '2px', display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
        {isDone      && <span style={S.chip('muted')}>Done</span>}
        {isNext      && <span style={S.chip('red')}>Next</span>}
        {isCancelled && <span style={{ ...S.chip('muted'), opacity: .5 }}>Cancelled</span>}
        {race.is_sprint && <span style={S.chip('amb')}>Sprint</span>}
      </div>
    </div>
  );
}

/* ── Rationale tooltip content ── */
function RationaleRow({ rationale }) {
  if (!rationale) return null;
  const parts = rationale.split('; ').map(part => {
    const colon = part.lastIndexOf(':');
    if (colon < 0) return null;
    const key = part.slice(0, colon).replace(/_/g, ' ');
    const val = parseFloat(part.slice(colon + 1));
    if (isNaN(val)) return null;
    const color = val > 0.005 ? '#34d058' : val < -0.005 ? '#E10600' : '#444';
    return { key, val: val.toFixed(2), color };
  }).filter(Boolean);

  if (parts.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '5px', paddingTop: '5px', borderTop: '1px solid rgba(255,255,255,.04)' }}>
      {parts.map(p => (
        <span key={p.key} style={{
          fontSize: '8px', padding: '1px 5px', borderRadius: '2px',
          background: `${p.color}15`, color: p.color,
          fontFamily: "'DM Mono', monospace", letterSpacing: '.3px',
        }}>
          {p.key}: {p.val}
        </span>
      ))}
    </div>
  );
}

/* ── A qualifying order, predicted or actual ── */
function OrderList({ title, subtitle, rows, predicted }) {
  const [hovered, setHovered] = useState(null);
  return (
    <div style={{ ...S.panel, background: '#101010' }}>
      <div style={{ padding: '12px 18px', borderBottom: '1px solid rgba(255,255,255,.055)' }}>
        <div style={{ ...S.label, fontSize: '10px', letterSpacing: '2.5px' }}>{title}</div>
        <div style={{ fontSize: '10px', color: '#888', marginTop: '4px' }}>{subtitle}</div>
      </div>
      {rows.map((row, i) => {
        const pos = i + 1;
        const gained = predicted?.[row.driver_id] ? predicted[row.driver_id] - pos : null;
        return (
          <div key={row.driver_id} onMouseEnter={() => setHovered(row.driver_id)} onMouseLeave={() => setHovered(null)}
            style={{ display: 'grid', gridTemplateColumns: '34px 3px 24px minmax(0, 1fr) auto', gap: '8px', alignItems: 'center', padding: '6px 16px', borderBottom: '1px solid rgba(255,255,255,.02)', background: hovered === row.driver_id ? 'rgba(255,255,255,.025)' : 'transparent' }}>
            <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: '16px', color: pos === 1 ? '#E10600' : pos <= 3 ? '#dedede' : '#666', textAlign: 'center' }}>{pos}</div>
            <div style={{ height: '24px', background: getTeamColor(row.constructor_id), borderRadius: '1px' }} />
            <Avatar id={row.driver_id} team={row.constructor_id} />
            <div>
              <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: '14px', color: '#fff' }}>{surname(row.driver_id)}</div>
              <div style={{ fontSize: '9px', color: '#666', marginTop: '1px' }}>{row.constructor_id.replace(/_/g, ' ')}</div>
              {hovered === row.driver_id && <RationaleRow rationale={row.rationale} />}
            </div>
            {gained !== null && (
              <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: '14px', color: gained > 0 ? '#34d058' : gained < 0 ? '#E10600' : '#888' }}>
                {gained > 0 ? `↑${gained}` : gained < 0 ? `↓${-gained}` : '='}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Qualifying({ race }) {
  const { data } = useApi(race.qualifying_predicted || race.qualified ? `/api/predictions/${race.round}/qualifying` : null);
  if (!data && (race.qualifying_predicted || race.qualified)) return null;
  const { rows = [], actual = null } = data ?? {};
  const note = actual?.mae == null ? '' : `${actual.mae.toFixed(1)} places off on average · pole ${actual.pole_correct ? 'correct' : 'missed'} · ${actual.top3_hits}/3 of the top three`;
  return (
    <section style={{ marginBottom: '44px' }}>
      <StageHeader label="Qualifying" note={note} />
      <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '16px', alignItems: 'start' }}>
        {rows.length ? <OrderList title="Predicted" subtitle="From earlier races only" rows={rows} /> : <Pending title="Predicted qualifying">{whenQualifyingPrediction(race)}</Pending>}
        {actual
          ? <OrderList title="Actual" subtitle={rows.length ? 'Arrow = places gained or lost against the prediction' : 'Official qualifying order'} rows={actual.rows} predicted={Object.fromEntries(rows.map((r, i) => [r.driver_id, i + 1]))} />
          : <Pending title="Actual qualifying">{whenQualifyingResult(race)}</Pending>}
      </div>
    </section>
  );
}

/* ── Predicted and actual podium, with the top three qualifiers ── */
const PLACES = [['first', '1st'], ['second', '2nd'], ['third', '3rd']];
const CLOSER = { model: 'The model was closer', qualifying: 'Qualifying was closer', level: 'Level' };

function PodiumRows({ data }) {
  const real = data.actual?.podium.map((r) => r.driver_id) ?? [];
  const team = Object.fromEntries([...data.rows, ...(data.actual?.podium ?? [])].map((r) => [r.driver_id, r.constructor_id]));
  const lines = [
    data.rows.length && { label: 'Predicted podium', ids: data.model_podium, score: data.actual?.model },
    data.rows.length && { label: 'Top three qualifiers', ids: data.baseline_podium, score: data.actual?.qualifying },
    real.length && { label: 'Actual podium', ids: real },
  ].filter(Boolean);
  return (
    <div style={{ ...S.panel, background: '#101010' }}>
      {lines.map(({ label, ids, score }) => (
        <div key={label} style={{ padding: '14px 18px', borderBottom: '1px solid rgba(255,255,255,.03)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', marginBottom: '8px' }}>
            <span style={S.label}>{label}</span>
            {score && <span style={{ fontSize: '10px', color: '#888', fontFamily: MONO }}>{score.drivers}/3 drivers · {score.exact}/3 exact</span>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px' }}>
            {ids.map((id, i) => {
              const exact = score && real[i] === id;
              const near = score && !exact && real.includes(id);
              return (
                <div key={id} style={{ borderLeft: `3px solid ${getTeamColor(team[id] || '')}`, paddingLeft: '10px', minWidth: 0 }}>
                  <div style={{ fontSize: '9px', color: '#888' }}>{PLACES[i][1]}{exact ? ' ✓' : near ? ' · on podium' : ''}</div>
                  <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: '16px', overflow: 'hidden', textOverflow: 'ellipsis', color: exact ? '#34d058' : near ? '#F59E0B' : '#fff' }}>{surname(id)}</div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function Chances({ data }) {
  const finish = data.actual?.finish;
  const head = ['Qual', '1st', '2nd', '3rd', ...(finish ? ['Result'] : [])];
  const grid = { display: 'grid', gridTemplateColumns: `3px minmax(0, 1fr) repeat(${head.length}, clamp(35px, 5vw, 60px))`, gap: '6px', alignItems: 'center', padding: '7px 16px', borderBottom: '1px solid rgba(255,255,255,.02)' };
  const cell = { textAlign: 'right', fontFamily: MONO, fontSize: '11px' };
  const placed = (v) => (v == null ? 'none' : typeof v === 'number' ? `P${v}` : v);
  return (
    <div style={{ ...S.panel, background: '#101010' }}>
      <div style={{ padding: '12px 18px', borderBottom: '1px solid rgba(255,255,255,.055)' }}>
        <div style={{ ...S.label, fontSize: '10px', letterSpacing: '2.5px' }}>Chance of each place</div>
        <div style={{ fontSize: '10px', color: '#888', marginTop: '4px' }}>Trained on {data.trained_on.races} races, through {data.trained_on.through.replace('Grand Prix', 'GP')}</div>
      </div>
      <div style={{ ...grid, color: '#888', fontSize: '9px' }}><span /><span>Driver</span>{head.map((h) => <span key={h} style={{ textAlign: 'right' }}>{h}</span>)}</div>
      {data.rows.map((row) => (
        <div key={row.driver_id} style={grid}>
          <div style={{ height: '22px', background: getTeamColor(row.constructor_id), borderRadius: '1px' }} />
          <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: '14px', color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis' }}>{surname(row.driver_id)}</div>
          <div style={{ ...cell, color: '#888' }}>{row.quali_position ? `P${row.quali_position}` : 'none'}</div>
          {PLACES.map(([key]) => <div key={key} style={{ ...cell, color: row[key] >= 0.1 ? '#fff' : '#888' }}>{pct(row[key])}</div>)}
          {finish && <div style={{ ...cell, color: finish[row.driver_id] <= 3 ? '#34d058' : '#dedede' }}>{placed(finish[row.driver_id])}</div>}
        </div>
      ))}
    </div>
  );
}

function Podium({ race }) {
  const { data } = useApi(race.podium_predicted || race.finished ? `/api/predictions/${race.round}/podium` : null);
  if (!data && (race.podium_predicted || race.finished)) return null;
  const closer = data?.actual?.closer;
  return (
    <section>
      <StageHeader label="Podium" note={race.podium_predicted ? 'Made after qualifying, frozen at the start of the race' : ''} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {closer && (
          <div style={{ ...S.panel, background: '#101010', padding: '16px 20px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px' }}>
            <span style={S.chip(closer === 'model' ? 'grn' : closer === 'qualifying' ? 'red' : 'muted')}>{CLOSER[closer]}</span>
            <span style={{ fontSize: '12px', color: '#888' }}>Closer = more podium drivers named, then more in the exact place.</span>
          </div>
        )}
        {!race.podium_predicted && <Pending title="Predicted podium">{whenPodiumPrediction(race)}</Pending>}
        {data && <PodiumRows data={data} />}
        {!race.finished && <Pending title="Actual podium">{whenPodiumResult(race)}</Pending>}
        {data?.rows.length > 0 && <Chances data={data} />}
      </div>
    </section>
  );
}

/* ── Session schedule for upcoming races ── */
function SessionSchedule({ race }) {
  if (!race) return null;

  const fmtSession = (utc) => {
    if (!utc) return null;
    const d = new Date(utc);
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const day = d.getUTCDate();
    const month = months[d.getUTCMonth()];
    const h = String(d.getUTCHours()).padStart(2, '0');
    const m = String(d.getUTCMinutes()).padStart(2, '0');
    return { date: `${day} ${month}`, time: `${h}:${m} UTC` };
  };

  const sessions = [
    race.is_sprint && race.sprint_quali_start_utc ? { label: 'Sprint Qualifying', utc: race.sprint_quali_start_utc, color: '#F59E0B' } : null,
    race.is_sprint && race.sprint_start_utc ? { label: 'Sprint Race', utc: race.sprint_start_utc, color: '#F59E0B' } : null,
    race.quali_start_utc ? { label: 'Qualifying', utc: race.quali_start_utc, color: '#dedede' } : null,
    race.race_start_utc  ? { label: 'Race',       utc: race.race_start_utc,  color: '#E10600'  } : null,
  ].filter(Boolean);

  return (
    <div style={{ background: '#101010', border: '1px solid rgba(255,255,255,.055)', borderRadius: '3px', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '20px 28px', borderBottom: '1px solid rgba(255,255,255,.055)', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px' }}>
        <div>
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: '20px', color: '#fff', marginBottom: '4px' }}>
            Upcoming Race Weekend
          </div>
          <div style={{ fontSize: '11px', color: '#888' }}>
            {race.name} · {new Date(race.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
          </div>
        </div>
        {race.is_sprint && (
          <span style={{ ...S.chip('amb'), alignSelf: 'flex-start' }}>Sprint Weekend</span>
        )}
      </div>

      {/* Session table */}
      {sessions.length > 0 && (
        <div style={{ padding: '20px 28px' }}>
          <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#888', marginBottom: '14px' }}>
            Session Schedule
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
            {sessions.map((s, i) => {
              const fmt = fmtSession(s.utc);
              return (
                <div key={s.label} style={{
                  display: 'grid', gridTemplateColumns: '3px 1fr auto auto',
                  gap: '12px', alignItems: 'center',
                  padding: '12px 0',
                  borderBottom: i < sessions.length - 1 ? '1px solid rgba(255,255,255,.04)' : 'none',
                }}>
                  <div style={{ height: '28px', width: '3px', background: s.color, borderRadius: '1px', flexShrink: 0 }} />
                  <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '15px', color: '#fff' }}>
                    {s.label}
                  </div>
                  <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: '#888' }}>
                    {fmt?.date}
                  </div>
                  <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: '#888', textAlign: 'right' }}>
                    {fmt?.time}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

    </div>
  );
}

/* ── Stage label ── */
function StageHeader({ label, note }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '16px', marginBottom: '12px' }}>
      <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '3px', textTransform: 'uppercase', color: '#888', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ width: '14px', height: '1px', background: '#E10600', display: 'inline-block' }} />
        {label}
      </div>
      <div style={{ fontSize: '10px', color: '#888' }}>{note}</div>
    </div>
  );
}

/* ── Main ── */
export function RaceDetail() {
  const { round } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { data: calendar } = useApi('/api/calendar');

  if (params.has('season')) return <Navigate to="/race" replace />; // links to the old season view

  const races = calendar?.races ?? [];
  // cancelled races sit in the strip by date, greyed out and not clickable
  const strip = [...races, ...(calendar?.cancelled ?? []).map((r) => ({ ...r, cancelled: true }))].sort((a, b) => a.date.localeCompare(b.date));
  const race = races.find((r) => r.round === Number(round)) ?? races.find((r) => r.round === calendar.next_round) ?? races.at(-1);
  const stage = !race ? null : race.finished ? ['muted', 'Complete'] : race.qualified ? ['grn', 'After qualifying'] : race.round === calendar.next_round ? ['red', 'Next race'] : ['muted', 'Upcoming'];

  return (
    <div className="m-wrap" style={S.wrap}>
      <div style={{ padding: '56px 0 80px' }}>
        <Eyebrow>{calendar?.season} season</Eyebrow>
        <h1 style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 'clamp(24px, 2.5vw, 36px)', color: '#fff', letterSpacing: '-.5px', lineHeight: 1, marginBottom: '20px' }}>Races</h1>

        <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '2px', marginBottom: '48px', scrollbarWidth: 'none' }}>
          {strip.map((r) => (
            <CircuitCard key={`${r.short}${r.date}`} race={r} selected={r === race}
              status={r.cancelled ? 'cancelled' : r.finished ? 'done' : r.round === calendar.next_round ? 'next' : 'upcoming'}
              onClick={() => navigate(`/race/${r.round}`, { replace: true })} />
          ))}
        </div>

        {race && (
          <>
            <h2 style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 'clamp(40px, 4.5vw, 64px)', color: '#fff', lineHeight: .92, letterSpacing: '-2px', marginBottom: '12px' }}>
              {race.name.replace(' Grand Prix', '')}<br />Grand Prix
            </h2>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '36px' }}>
              <span style={S.chip(stage[0])}>{stage[1]}</span>
              <span style={S.chip('muted')}>Round {race.round}</span>
              <span style={S.chip('muted')}>{fmtDate(race.date)}</span>
              {race.is_sprint && <span style={S.chip('amb')}>Sprint weekend</span>}
            </div>
            {!race.qualified && !race.finished && <div style={{ marginBottom: '36px' }}><SessionSchedule race={race} /></div>}
            <Qualifying key={`q${race.round}`} race={race} />
            <Podium key={`p${race.round}`} race={race} />
          </>
        )}
      </div>
    </div>
  );
}
