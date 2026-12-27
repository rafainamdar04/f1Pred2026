import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { getTeamColor } from '../constants/teamColors';
import { getCircuitSvg } from '../constants/circuits';
import { computeRacePhase } from '../utils/phase';
import { getDriverImage } from '../constants/drivers';
import { useSeason } from '../hooks/useSeason';
import { SeasonSwitch } from '../components/SeasonSwitch';

const S = {
  wrap: { maxWidth: '1180px', margin: '0 auto', padding: '0 48px' },
  chip: (v) => ({
    display: 'inline-flex', alignItems: 'center',
    fontSize: '9px', fontWeight: 600, letterSpacing: '2px', textTransform: 'uppercase',
    padding: '3px 8px', borderRadius: '2px',
    ...(v === 'red'       ? { background: 'rgba(225,6,0,.1)',     color: '#E10600', border: '1px solid rgba(225,6,0,.2)' }  :
       v === 'grn'       ? { background: 'rgba(52,208,88,.08)',   color: '#34d058', border: '1px solid rgba(52,208,88,.2)' } :
       v === 'amb'       ? { background: 'rgba(245,158,11,.08)', color: '#F59E0B', border: '1px solid rgba(245,158,11,.2)' } :
                           { background: 'rgba(255,255,255,.04)', color: '#444',    border: '1px solid rgba(255,255,255,.055)' }),
  }),
};

/* ── Determine race status from calendar + results ── */
function getRaceStatus(race, resultsRounds, roundsComplete) {
  if (resultsRounds?.includes(race.round)) return 'done';
  if (race.round === roundsComplete + 1) return 'next';
  if (race.round <= roundsComplete) return 'done';
  return 'upcoming';
}

/* ── Race-week phase → header chip ── */
const PHASE_CHIP = {
  completed: { v: 'muted', label: 'Complete' },
  postquali: { v: 'grn',   label: 'After Qualifying' },
  prequali:  { v: 'red',   label: 'Before Qualifying' },
  upcoming:  { v: 'muted', label: 'Upcoming' },
};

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
      <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#444' }}>
        {race.short}
      </div>
      <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '13px', color: '#fff', lineHeight: 1.15 }}>
        {race.name.replace(' Grand Prix', '')}
      </div>
      <div style={{ fontSize: '9px', color: '#444' }}>{fmtDate(race.date)}</div>
      <div style={{ marginTop: '2px', display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
        {isDone      && <span style={S.chip('muted')}>Done</span>}
        {isNext      && <span style={S.chip('red')}>Next</span>}
        {isCancelled && <span style={{ ...S.chip('muted'), opacity: .5 }}>Cancelled</span>}
        {race.is_sprint && <span style={S.chip('amb')}>Sprint</span>}
      </div>
    </div>
  );
}

/* ── Status badge for DNF / DNS / DSQ / Lapped ── */
const STATUS_STYLE = {
  DNF:    { bg: 'rgba(225,6,0,.15)',     color: '#E10600', border: '1px solid rgba(225,6,0,.3)'     },
  DNS:    { bg: 'rgba(255,255,255,.06)', color: '#555',    border: '1px solid rgba(255,255,255,.1)' },
  DSQ:    { bg: 'rgba(245,158,11,.12)', color: '#F59E0B', border: '1px solid rgba(245,158,11,.3)'  },
  Lapped: { bg: 'rgba(255,255,255,.04)', color: '#555',    border: '1px solid rgba(255,255,255,.07)'},
};

function StatusBadge({ status }) {
  const s = STATUS_STYLE[status];
  if (!s) return null;
  return (
    <div style={{
      fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '11px',
      letterSpacing: '1px', padding: '2px 6px', borderRadius: '2px',
      background: s.bg, color: s.color, border: s.border, textAlign: 'center', lineHeight: 1.4,
    }}>
      {status}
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

/* ── Prediction column ── */
function PredCol({ title, rows, updatedAt, subtitle = null, showDelta = false, preRanks = {} }) {
  const [hoveredId, setHoveredId] = useState(null);

  const formatRelative = (value) => {
    if (!value) return 'Updated unknown';
    const then = new Date(value).getTime();
    if (Number.isNaN(then)) return 'Updated unknown';
    const diffMinutes = Math.max(0, Math.floor((Date.now() - then) / 60000));
    if (diffMinutes < 1) return 'Updated just now';
    if (diffMinutes < 60) return `Updated ${diffMinutes}m ago`;
    const hours = Math.floor(diffMinutes / 60);
    if (hours < 24) return `Updated ${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `Updated ${days}d ago`;
  };

  if (!rows || rows.length === 0) {
    return (
      <div style={{ background: '#101010', border: '1px solid rgba(255,255,255,.055)', borderRadius: '3px', overflow: 'hidden' }}>
        <div style={{ padding: '12px 18px', borderBottom: '1px solid rgba(255,255,255,.055)' }}>
          <div style={{ fontSize: '10px', fontWeight: 600, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#888' }}>{title}</div>
          <div style={{ fontSize: '9px', color: '#444', marginTop: '4px' }}>{formatRelative(updatedAt)}</div>
        </div>
        <div style={{ padding: '48px 24px', textAlign: 'center' }}>
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '22px', color: '#444', marginBottom: '8px' }}>No Data</div>
          <div style={{ fontSize: '12px', color: '#444' }}>Not available yet</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ background: '#101010', border: '1px solid rgba(255,255,255,.055)', borderRadius: '3px', overflow: 'hidden' }}>
      <div style={{ padding: '12px 18px', borderBottom: '1px solid rgba(255,255,255,.055)' }}>
        <div style={{ fontSize: '10px', fontWeight: 600, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#888' }}>{title}</div>
        <div style={{ fontSize: '9px', color: '#444', marginTop: '4px' }}>{subtitle ?? formatRelative(updatedAt)}</div>
      </div>
      {rows.map((row, idx) => {
        const pos = row.finish_position ?? (idx + 1);
        const status = row.status || 'Finished';
        const isOut = status === 'DNF' || status === 'DNS' || status === 'DSQ';
        const tc = getTeamColor(row.constructor_id || row.constructor_name || '');
        const preRank = preRanks[row.driver_id] || 0;
        const delta = showDelta && preRank ? preRank - pos : null;
        const posColor = isOut ? '#333' : pos === 1 ? '#E10600' : pos <= 3 ? '#dedede' : pos <= 10 ? '#666' : '#333';
        const rowOpacity = isOut ? 0.5 : status === 'Lapped' ? 0.7 : 1;
        const isHovered = hoveredId === row.driver_id;
        const imgSrc = getDriverImage(row.driver_id);

        return (
          <div
            key={row.driver_id || idx}
            onMouseEnter={() => setHoveredId(row.driver_id)}
            onMouseLeave={() => setHoveredId(null)}
            style={{
              display: 'grid', gridTemplateColumns: '34px 3px 24px 1fr auto',
              gap: '8px', alignItems: 'center',
              padding: '6px 16px',
              borderBottom: '1px solid rgba(255,255,255,.02)',
              opacity: rowOpacity,
              background: isHovered ? 'rgba(255,255,255,.025)' : 'transparent',
              transition: 'background .12s',
              cursor: 'default',
            }}
          >
            {/* Position or status badge */}
            {isOut ? (
              <StatusBadge status={status} />
            ) : status === 'Lapped' ? (
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: '14px', color: posColor }}>{pos}</div>
                <div style={{ fontSize: '7px', color: '#444', letterSpacing: '1px' }}>LAP</div>
              </div>
            ) : (
              <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: '16px', color: posColor, textAlign: 'center' }}>{pos}</div>
            )}

            <div style={{ height: '24px', background: tc, borderRadius: '1px', flexShrink: 0, opacity: isOut ? 0.4 : 1 }} />

            {/* Driver avatar */}
            <div style={{
              width: '24px', height: '24px', borderRadius: '50%', overflow: 'hidden', flexShrink: 0,
              background: `${tc}22`,
            }}>
              {imgSrc ? (
                <img src={imgSrc} alt={row.driver_id}
                  style={{ width: '110%', height: '140%', objectFit: 'cover', objectPosition: 'top center', marginLeft: '-5%', marginTop: '-8%' }}
                  onError={e => { e.currentTarget.style.display = 'none'; }}
                />
              ) : null}
            </div>

            <div>
              <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '14px', color: isOut ? '#555' : '#fff' }}>
                {(row.driver_id || row.driver_name || '').split('_').pop().toUpperCase()}
              </div>
              <div style={{ fontSize: '9px', color: '#333', marginTop: '1px' }}>{(row.constructor_id || row.constructor_name || '').replace(/_/g, ' ')}</div>
              {/* Rationale on hover */}
              {isHovered && <RationaleRow rationale={row.rationale} />}
            </div>

            {/* Delta arrow */}
            {delta !== null ? (
              <div style={{
                fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '14px', textAlign: 'right',
                color: delta > 0 ? '#34d058' : delta < 0 ? '#E10600' : '#444',
              }}>
                {delta > 0 ? `↑${delta}` : delta < 0 ? `↓${Math.abs(delta)}` : '='}
              </div>
            ) : (
              !showDelta && row.points > 0 ? (
                <div style={{ fontSize: '10px', color: '#888', textAlign: 'right', fontFamily: "'DM Mono', monospace", whiteSpace: 'nowrap' }}>
                  {row.points} {row.points === 1 ? 'pt' : 'pts'}
                </div>
              ) : null
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ── Podium chances, with the two podiums side by side ── */
const PLACES = [['first', '1st'], ['second', '2nd'], ['third', '3rd']];
const pct = (v) => v < 0.005 ? '<1%' : `${(v * 100).toFixed(0)}%`;
const surname = (id) => (id || '').split('_').pop().toUpperCase();

function PodiumPicks({ podium, actual }) {
  const lines = [
    { label: 'Podium model', ids: podium.model_podium },
    { label: 'Qualifying only', ids: podium.baseline_podium },
    actual.length === 3 && { label: 'Actual', ids: actual, result: true },
  ].filter(Boolean);
  const team = Object.fromEntries(podium.rows.map(r => [r.driver_id, r.constructor_id]));
  return (
    <div style={{ background: '#101010', border: '1px solid rgba(255,255,255,.055)', borderRadius: '3px', overflow: 'hidden', marginBottom: '16px' }}>
      {lines.map(({ label, ids, result }) => (
        <div key={label} style={{ display: 'grid', gridTemplateColumns: '96px repeat(3, minmax(0, 1fr))', gap: '10px', alignItems: 'center', padding: '14px 18px', borderBottom: '1px solid rgba(255,255,255,.03)' }}>
          <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '1.5px', textTransform: 'uppercase', color: '#888', lineHeight: 1.5 }}>{label}</div>
          {ids.map((id, i) => {
            const right = !result && actual[i] === id;
            const onPodium = !result && !right && actual.includes(id);
            return (
              <div key={id} style={{ borderLeft: `3px solid ${getTeamColor(team[id] || '')}`, paddingLeft: '10px', minWidth: 0 }}>
                <div style={{ fontSize: '9px', color: '#888' }}>{PLACES[i][1]}{right ? ' ✓' : onPodium ? ' · on podium' : ''}</div>
                <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '16px', overflow: 'hidden', textOverflow: 'ellipsis', color: right ? '#34d058' : onPodium ? '#F59E0B' : '#fff' }}>{surname(id)}</div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function PodiumChances({ podium }) {
  const cell = { textAlign: 'right', fontFamily: "'DM Mono', monospace", fontSize: '11px' };
  const grid = { display: 'grid', gridTemplateColumns: '3px minmax(0, 1fr) 34px repeat(3, 40px)', gap: '8px', alignItems: 'center', padding: '7px 16px', borderBottom: '1px solid rgba(255,255,255,.02)' };
  return (
    <div style={{ background: '#101010', border: '1px solid rgba(255,255,255,.055)', borderRadius: '3px', overflow: 'hidden' }}>
      <div style={{ padding: '12px 18px', borderBottom: '1px solid rgba(255,255,255,.055)' }}>
        <div style={{ fontSize: '10px', fontWeight: 600, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#888' }}>Chance of each place</div>
        <div style={{ fontSize: '9px', color: '#888', marginTop: '4px' }}>
          Trained on {podium.trained_on.races} races, through {podium.trained_on.through.replace('Grand Prix', 'GP')}
        </div>
      </div>
      <div style={{ ...grid, color: '#888' }}>
        <span /><span style={{ fontSize: '9px' }}>Driver</span>
        {['Qual', '1st', '2nd', '3rd'].map(h => <span key={h} style={{ fontSize: '9px', textAlign: 'right' }}>{h}</span>)}
      </div>
      {podium.rows.map(row => (
        <div key={row.driver_id} style={grid}>
          <div style={{ height: '22px', background: getTeamColor(row.constructor_id || ''), borderRadius: '1px' }} />
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '14px', color: '#fff' }}>{surname(row.driver_id)}</div>
          <div style={{ ...cell, color: '#888' }}>{row.quali_position ? `P${row.quali_position}` : '-'}</div>
          {PLACES.map(([key]) => <div key={key} style={{ ...cell, color: row[key] >= 0.1 ? '#fff' : '#888' }}>{pct(row[key])}</div>)}
        </div>
      ))}
    </div>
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

  const fmtOpen = (d) => d
    ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC'
    : 'soon';

  return (
    <div style={{ background: '#101010', border: '1px solid rgba(255,255,255,.055)', borderRadius: '3px', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '20px 28px', borderBottom: '1px solid rgba(255,255,255,.055)', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px' }}>
        <div>
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: '20px', color: '#fff', marginBottom: '4px' }}>
            Upcoming Race Weekend
          </div>
          <div style={{ fontSize: '11px', color: '#444' }}>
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
          <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#444', marginBottom: '14px' }}>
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
                  <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: '#666' }}>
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

      {/* Prediction opens notice */}
      <div style={{
        padding: '14px 28px', borderTop: '1px solid rgba(255,255,255,.04)',
        background: 'rgba(225,6,0,.03)',
        display: 'flex', alignItems: 'center', gap: '10px',
      }}>
        <div style={{ fontSize: '11px', color: '#555' }}>
          Qualifying prediction opens {fmtOpen(race.prequali_at_utc)}
        </div>
      </div>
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
  const { round: roundParam } = useParams();
  const navigate = useNavigate();
  const { isPast, api, link } = useSeason();
  const { data: calendar } = useApi(api('/api/calendar'));
  const { data: status } = useApi(isPast ? null : '/api/status');
  const { data: results } = useApi(api('/api/race-results'));

  const roundsComplete = isPast ? (results?.races?.length ?? 0) : (status?.rounds_completed ?? 0);
  const statusReady = isPast ? results != null : status != null;
  const resultsRounds = results?.races?.map(r => r.round) ?? [];

  const [selectedRound, setSelectedRound] = useState(roundParam ? parseInt(roundParam, 10) : null);

  useEffect(() => {
    if (!roundParam && !statusReady) return;
    if (!roundParam && calendar?.races?.length) {
      const nextRace = calendar.races.find(r => r.round > roundsComplete);
      if (nextRace) setSelectedRound(nextRace.round);
      else setSelectedRound(calendar.races[calendar.races.length - 1]?.round ?? null);
    }
  }, [roundParam, calendar, roundsComplete, statusReady]);

  const races = calendar?.races ?? [];
  // cancelled races sit in the strip by date, greyed out and not clickable
  const strip = [
    ...races.map(race => ({ race, key: `r${race.round}` })),
    ...(calendar?.cancelled ?? []).map(race => ({ race, key: `c${race.short}${race.date}`, cancelled: true })),
  ].sort((a, b) => a.race.date.localeCompare(b.race.date));
  const selectedRace = races.find(r => r.round === selectedRound);
  const { phase, prequali_available: prequaliReady, postquali_available: postqualiReady, result_available: resultReady }
    = computeRacePhase(selectedRace);

  // 2026 published full race orders; from 2027 there is one podium prediction, made after qualifying
  const podiumSeason = selectedRace?.race_prediction === 'podium';
  const { data: podium } = useApi(podiumSeason && postqualiReady ? api(`/api/predictions/${selectedRound}/podium`) : null);
  const { data: prequali } = useApi(selectedRound && !podiumSeason && prequaliReady ? api(`/api/predictions/${selectedRound}/prequali`) : null);
  const { data: postquali } = useApi(selectedRound && !podiumSeason && postqualiReady ? api(`/api/predictions/${selectedRound}/postquali`) : null);
  const hasQualiPrediction = selectedRace?.has_qualifying_prediction !== false;
  const { data: qualifying } = useApi(selectedRound && prequaliReady && phase !== 'upcoming' && hasQualiPrediction ? api(`/api/predictions/${selectedRound}/qualifying`) : null);
  const { data: accuracy } = useApi(selectedRound && resultsRounds.includes(selectedRound) ? api(`/api/predictions/${selectedRound}/accuracy`) : null);

  const actualResult = results?.races?.find(r => r.round === selectedRound);

  const preRanks = {};
  prequali?.rows?.forEach((row, idx) => { preRanks[row.driver_id] = idx + 1; });

  // the result is compared with the last prediction published before the race
  const latestPrediction = postquali ?? prequali;
  const latestRanks = {};
  latestPrediction?.rows?.forEach((row, idx) => { latestRanks[row.driver_id] = idx + 1; });
  const hasPrediction = Object.keys(latestRanks).length > 0;

  const actualRows = actualResult
    ? (actualResult.podium || []).map(p => ({
        driver_id: p.driver_id || '',
        driver_name: p.driver_name || '',
        constructor_name: p.constructor_name || '',
        constructor_id: p.constructor_id || '',
        finish_position: p.finish_position ?? null,
        points: p.points ?? 0,
        status: p.status || 'Finished',
      }))
    : [];

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';

  return (
    <div style={S.wrap}>
      <div style={{ padding: '56px 0 80px' }}>
        {/* Section header */}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: '20px' }}>
          <div>
            <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '3px', textTransform: 'uppercase', color: '#444', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '14px', height: '1px', background: '#E10600', display: 'inline-block' }} />
              {calendar?.season} Season
            </div>
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 'clamp(24px, 2.5vw, 36px)', color: '#fff', letterSpacing: '-.5px', lineHeight: 1 }}>Race Calendar</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '10px' }}>
            <SeasonSwitch onChange={(year) => { setSelectedRound(null); navigate(year ? `/race?season=${year}` : '/race', { replace: true }); }} />
            <div style={{ fontSize: '10px', color: '#444', textAlign: 'right', lineHeight: 1.8, fontFamily: "'DM Mono', monospace" }}>Click a circuit to view<br />prediction breakdown</div>
          </div>
        </div>

        {/* Circuit scroll */}
        <div style={{ marginBottom: '52px' }}>
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '2px', scrollbarWidth: 'none' }}>
            {strip.map(({ race, key, cancelled }) => {
              const status = cancelled ? 'cancelled' : getRaceStatus(race, resultsRounds, roundsComplete);
              return (
                <CircuitCard
                  key={key}
                  race={race}
                  selected={race.round === selectedRound}
                  status={status}
                  onClick={() => {
                    setSelectedRound(race.round);
                    navigate(link(`/race/${race.round}`), { replace: true });
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Detail panel */}
        {selectedRace && (
          <div>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '36px', gap: '20px' }}>
              <div>
                <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 'clamp(40px, 4.5vw, 64px)', color: '#fff', lineHeight: .92, letterSpacing: '-2px', marginBottom: '12px' }}>
                  {selectedRace.name.replace(' Grand Prix', '')}<br />Grand Prix
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={S.chip(PHASE_CHIP[phase]?.v ?? 'muted')}>
                    {PHASE_CHIP[phase]?.label ?? 'Upcoming'}
                  </span>
                  <span style={S.chip('muted')}>Round {selectedRound}</span>
                  <span style={S.chip('muted')}>{fmtDate(selectedRace.date)}</span>
                  {(selectedRace.is_sprint || actualResult?.is_sprint) && (
                    <span style={S.chip('amb')}>Sprint Weekend</span>
                  )}
                </div>
              </div>
            </div>

            {/* Accuracy banner */}
            {accuracy && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap',
                background: '#101010', border: '1px solid rgba(255,255,255,.055)',
                borderRadius: '3px', padding: '14px 20px', marginBottom: '24px',
              }}>
                <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#444', marginRight: '4px' }}>Model accuracy</div>
                <div style={{
                  ...S.chip(accuracy.p1_correct ? 'grn' : accuracy.hits >= 2 ? 'amb' : 'red'),
                  fontSize: '10px', padding: '4px 10px',
                }}>
                  {accuracy.hits}/3 top-3 hits{accuracy.p1_correct ? ' · P1 correct' : ''}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginLeft: 'auto' }}>
                  {['Predicted', 'Actual'].map((label, li) => {
                    const ids = li === 0 ? accuracy.predicted_top3 : accuracy.actual_top3;
                    return (
                      <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '9px', color: '#444', letterSpacing: '1px', textTransform: 'uppercase' }}>{label}:</span>
                        {ids.map((id, i) => (
                          <span key={id} style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '13px', color: i === 0 ? '#fff' : '#888' }}>
                            {id.split('_').pop().toUpperCase()}
                          </span>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Sprint result section */}
            {actualResult?.sprint_podium?.length > 0 && (
              <div style={{ marginBottom: '24px' }}>
                <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '3px', textTransform: 'uppercase', color: '#F59E0B', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '14px', height: '1px', background: '#F59E0B', display: 'inline-block' }} />
                  Sprint Race Result
                </div>
                <div style={{ background: '#101010', border: '1px solid rgba(245,158,11,.2)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ padding: '10px 18px', borderBottom: '1px solid rgba(245,158,11,.15)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ fontSize: '10px', fontWeight: 600, letterSpacing: '2.5px', textTransform: 'uppercase', color: '#F59E0B' }}>Sprint top 8</div>
                    <div style={{ fontSize: '9px', color: '#444' }}>Points awarded: 8-7-6-5-4-3-2-1</div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
                    {actualResult.sprint_podium.map((p, idx) => {
                      const tc = getTeamColor(p.constructor_name || '');
                      const posColor = idx === 0 ? '#F59E0B' : idx < 3 ? '#dedede' : '#666';
                      return (
                        <div key={p.driver_id || idx} style={{
                          display: 'grid', gridTemplateColumns: '28px 3px 1fr auto',
                          gap: '8px', alignItems: 'center',
                          padding: '8px 16px',
                          borderBottom: '1px solid rgba(255,255,255,.02)',
                        }}>
                          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: '16px', color: posColor, textAlign: 'center' }}>{idx + 1}</div>
                          <div style={{ height: '24px', background: tc, borderRadius: '1px', flexShrink: 0 }} />
                          <div>
                            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '14px', color: '#fff' }}>
                              {(p.driver_name || p.driver_id || '').split(' ').pop().toUpperCase()}
                            </div>
                            <div style={{ fontSize: '9px', color: '#444' }}>{p.constructor_name || ''}</div>
                          </div>
                          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '15px', color: '#F59E0B', textAlign: 'right' }}>
                            {p.points} {p.points === 1 ? 'pt' : 'pts'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Qualifying: predicted vs actual */}
            {qualifying && (
              <div style={{ marginBottom: '36px' }}>
                <StageHeader label="Qualifying" note={qualifying.actual
                  ? `${qualifying.actual.mae.toFixed(1)} places off on average · pole ${qualifying.actual.pole_correct ? 'correct' : 'missed'} · ${qualifying.actual.top3_hits}/3 of top 3`
                  : 'Actual order appears here after qualifying'} />
                <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: qualifying.actual ? 'repeat(2, 1fr)' : '1fr', gap: '16px' }}>
                  <PredCol title="Predicted Qualifying" rows={qualifying.rows ?? []} updatedAt={qualifying.created_at ?? null} />
                  {qualifying.actual && (
                    <PredCol
                      title="Actual Qualifying"
                      subtitle="Arrow = places gained or lost against the prediction, = no change"
                      rows={qualifying.actual.rows}
                      showDelta
                      preRanks={Object.fromEntries(qualifying.rows.map((row, idx) => [row.driver_id, idx + 1]))}
                    />
                  )}
                </div>
              </div>
            )}
            {podiumSeason && phase !== 'upcoming' && <StageHeader label="Podium" note={podium ? 'Made after qualifying, frozen at the start of the race' : ''} />}

            {/* Comparison grid, gated by race-week phase */}
            {(() => {
              const showActual = resultReady && actualRows.length > 0;
              const fmtOpen = (d) => d
                ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC'
                : 'soon';

              if (phase === 'upcoming') {
                return <SessionSchedule race={selectedRace} />;
              }

              if (podiumSeason && podium) {
                return (
                  <>
                    <PodiumPicks podium={podium} actual={showActual ? actualRows.slice(0, 3).map(r => r.driver_id) : []} />
                    <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: showActual ? 'repeat(2, minmax(0, 1fr))' : '1fr', gap: '16px', alignItems: 'start' }}>
                      <PodiumChances podium={podium} />
                      {showActual && <PredCol title="Actual Result" subtitle="Points scored in the Grand Prix" rows={actualRows} />}
                    </div>
                  </>
                );
              }

              if (podiumSeason && !showActual) {
                return (
                  <div style={{ padding: '48px 24px', textAlign: 'center', background: '#101010', border: '1px solid rgba(255,255,255,.055)', borderRadius: '3px' }}>
                    <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '22px', color: '#888', marginBottom: '8px' }}>
                      {phase === 'prequali' ? 'After Qualifying' : 'Prediction Pending'}
                    </div>
                    <div style={{ fontSize: '12px', color: '#888' }}>The podium is predicted once the qualifying results are in, and frozen when the race starts.</div>
                  </div>
                );
              }

              if (!prequali && !postquali && !showActual) {
                return (
                  <div style={{ padding: '48px 24px', textAlign: 'center', background: '#101010', border: '1px solid rgba(255,255,255,.055)', borderRadius: '3px' }}>
                    <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '22px', color: '#444', marginBottom: '8px' }}>Prediction Pending</div>
                    <div style={{ fontSize: '12px', color: '#444' }}>The {phase === 'prequali' ? 'pre-qualifying' : 'post-qualifying'} run hasn't completed yet.</div>
                  </div>
                );
              }

              const n = [prequali, postquali, showActual ? true : null].filter(Boolean).length;
              return (
                <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: n === 3 ? 'repeat(3, 1fr)' : n === 2 ? 'repeat(2, 1fr)' : '1fr', gap: '16px' }}>
                  {prequali && (
                    <PredCol
                      title="Race · Before Qualifying"
                      rows={prequali.rows ?? []}
                      updatedAt={prequali.created_at ?? null}
                    />
                  )}
                  {postquali && (
                    <PredCol
                      title="Race · After Qualifying"
                      rows={postquali.rows ?? []}
                      updatedAt={postquali.created_at ?? null}
                      showDelta={Object.keys(preRanks).length > 0}
                      preRanks={preRanks}
                    />
                  )}
                  {showActual && (
                    <PredCol
                      title="Actual Result"
                      subtitle={hasPrediction
                        ? `Arrow = places gained or lost against the ${postquali ? '' : 'before-qualifying '}prediction, = no change`
                        : 'No prediction was published before this race'}
                      rows={actualRows}
                      showDelta={hasPrediction}
                      preRanks={latestRanks}
                    />
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
}
