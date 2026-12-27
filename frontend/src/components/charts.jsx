import { useEffect, useRef, useState } from 'react';
import { S, DISPLAY, MONO } from '../constants/styles';
import { getTeamColor } from '../constants/teamColors';
import { pct } from '../utils/format';

const GRID = 'rgba(255,255,255,.07)';
const small = { fontSize: '10px', color: '#888' };

/* Title, plot, finding and meaning, with the numbers in a table underneath */
export function Figure({ title, sub, finding, meaning, legend, table, children }) {
  return (
    <figure style={{ ...S.panel, overflow: 'visible', padding: '22px 24px', marginBottom: '16px' }}>
      <h3 style={{ ...S.panelTitle, fontSize: '18px' }}>{title}</h3>
      <div style={{ ...small, marginTop: '3px', marginBottom: '14px' }}>{sub}</div>
      {legend && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', marginBottom: '12px' }}>
          {legend.map(({ name, color, line }) => (
            <span key={name} style={{ ...small, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: line ? '14px' : '9px', height: line ? '2px' : '9px', background: color, borderRadius: line ? 0 : '2px' }} />{name}
            </span>
          ))}
        </div>
      )}
      {children}
      <figcaption style={{ ...S.text, marginTop: '18px' }}>
        <p style={{ color: '#dedede' }}>{finding}</p>
        <p style={{ marginTop: '6px' }}>{meaning}</p>
      </figcaption>
      {table && (
        <details style={{ marginTop: '12px' }}>
          <summary style={{ ...small, cursor: 'pointer' }}>Show the numbers</summary>
          <div style={{ overflowX: 'auto', marginTop: '8px' }}>
            <table style={{ borderCollapse: 'collapse' }}>
              <thead><tr>{table.head.map((h, i) => <th key={h} style={{ ...small, fontWeight: 600, textAlign: i ? 'right' : 'left', padding: '4px 14px 4px 0' }}>{h}</th>)}</tr></thead>
              <tbody>{table.rows.map((r) => <tr key={r[0]}>{r.map((v, i) => <td key={i} style={{ ...small, fontFamily: i ? MONO : 'inherit', textAlign: i ? 'right' : 'left', padding: '4px 14px 4px 0', whiteSpace: 'nowrap' }}>{v}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </details>
      )}
    </figure>
  );
}

/* Columns, stacked if a row has several parts. rows = [{ label, parts: [{ name, value, color }], low, high, mark, note }] */
export function Columns({ rows, max, ticks, format = pct, height = 190, markColor = '#f47230' }) {
  const [active, setActive] = useState(null);
  const y = (v) => `${(v / max) * 100}%`;
  return (
    <div style={{ paddingLeft: '36px' }}>
      <div style={{ position: 'relative', height, display: 'flex' }}>
        {ticks.map((t) => (
          <div key={t} style={{ position: 'absolute', left: 0, right: 0, bottom: y(t), borderTop: `1px solid ${GRID}` }}>
            <span style={{ ...small, position: 'absolute', right: '100%', top: '-7px', paddingRight: '8px', fontFamily: MONO }}>{format(t)}</span>
          </div>
        ))}
        {rows.map((row, i) => {
          const total = row.parts.reduce((sum, p) => sum + p.value, 0);
          return (
            <div key={row.label} tabIndex={0} role="img" aria-label={`${row.label}: ${format(total)}. ${row.note ?? ''}`}
              onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
              style={{ flex: 1, minWidth: 0, position: 'relative', outline: 'none', background: active === i ? 'rgba(255,255,255,.03)' : 'transparent' }}>
              <div style={{ position: 'absolute', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: 'min(60%, 34px)', height: y(total), display: 'flex', flexDirection: 'column-reverse', overflow: 'hidden', borderRadius: '4px 4px 0 0' }}>
                {row.parts.map((p, part) => <div key={p.name} style={{ height: `${total ? (p.value / total) * 100 : 0}%`, background: p.color, boxShadow: part ? 'inset 0 -1.5px 0 #0c0c0c' : 'none' }} />)}
              </div>
              {row.low != null && <div style={{ position: 'absolute', left: 'calc(50% - .75px)', width: '1.5px', bottom: y(row.low), height: y(row.high - row.low), background: '#dedede' }} />}
              {row.mark != null && <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', width: 'min(80%, 44px)', height: '3px', bottom: y(row.mark), background: markColor, boxShadow: '0 0 0 1px #0c0c0c' }} />}
              <div style={{ position: 'absolute', left: 0, right: 0, bottom: `calc(${y(Math.max(total, row.high ?? 0, row.mark ?? 0))} + 4px)`, textAlign: 'center', fontSize: '10px', color: '#dedede', fontFamily: MONO }}>{format(total)}</div>
              {active === i && row.note && (
                <div style={{
                  position: 'absolute', zIndex: 5, bottom: 'calc(100% + 4px)', [i < rows.length / 2 ? 'left' : 'right']: 0, pointerEvents: 'none', whiteSpace: 'pre-line',
                  width: 'max-content', maxWidth: '210px', background: '#1a1a1a', border: '1px solid rgba(255,255,255,.12)', borderRadius: '3px', padding: '8px 10px', fontSize: '11px', lineHeight: 1.6, color: '#dedede',
                }}>{row.note}</div>
              )}
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', borderTop: '1px solid rgba(255,255,255,.2)', paddingTop: '6px' }}>
        {rows.map((row) => <div key={row.label} style={{ ...small, fontSize: rows.length > 6 ? '9px' : '10px', flex: 1, minWidth: 0, textAlign: 'center', lineHeight: 1.3, padding: '0 1px' }}>{row.label}</div>)}
      </div>
    </div>
  );
}

/* Estimates with their 95% ranges around zero. rows = [{ label, value, low, high, text }] */
export function Ranges({ rows, limit }) {
  const x = (v) => `${50 + (v / limit) * 50}%`;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {rows.map((r) => (
        <div key={r.label}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '2px 12px', ...small, marginBottom: '6px' }}><span>{r.label}</span><span style={{ fontFamily: MONO, color: '#dedede' }}>{r.text}</span></div>
          <div style={{ position: 'relative', height: '14px', background: 'rgba(255,255,255,.03)' }}>
            <div style={{ position: 'absolute', left: '50%', top: '-3px', bottom: '-3px', width: '1px', background: 'rgba(255,255,255,.35)' }} />
            <div style={{ position: 'absolute', left: x(r.low), width: `${((r.high - r.low) / limit) * 50}%`, top: '6px', height: '2px', background: '#257de0' }} />
            <div style={{ position: 'absolute', left: `calc(${x(r.value)} - 5px)`, top: '2px', width: '10px', height: '10px', borderRadius: '50%', background: '#257de0', boxShadow: '0 0 0 2px #0c0c0c' }} />
          </div>
        </div>
      ))}
      <div style={{ display: 'flex', justifyContent: 'space-between', ...small }}><span>Lower chance</span><span>No effect</span><span>Higher chance</span></div>
    </div>
  );
}

/* One small panel per season: the champion's lead over the closest rival after each round */
export function LeadPanels({ seasons }) {
  return (
    <div className="m-two" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '14px' }}>
      {seasons.map((s) => <LeadPanel key={s.season} {...s} />)}
    </div>
  );
}

function LeadPanel({ season, champion_name, final_gap, rounds }) {
  const [active, setActive] = useState(null);
  const gaps = rounds.map((r) => r.gap);
  const [low, high] = [Math.min(0, ...gaps), Math.max(0, ...gaps)];
  const x = (i) => 3 + (i / (rounds.length - 1)) * 94;
  const y = (g) => 5 + ((high - g) / (high - low || 1)) * 50;
  const shown = active == null ? null : rounds[active];
  const move = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    setActive(Math.min(rounds.length - 1, Math.max(0, Math.round((((e.clientX - box.left) / box.width) * 100 - 3) / 94 * (rounds.length - 1)))));
  };
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: '14px', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{season} {champion_name}</div>
      <div style={{ ...small, fontFamily: MONO, whiteSpace: 'nowrap' }}>{shown ? `R${shown.round}: ${shown.gap > 0 ? '+' : ''}${shown.gap}` : `won by ${final_gap}`}</div>
      <svg viewBox="0 0 100 60" preserveAspectRatio="none" onMouseMove={move} onMouseLeave={() => setActive(null)} style={{ width: '100%', height: '72px', display: 'block' }}
        role="img" aria-label={`${season}: ${champion_name} won by ${final_gap} points and was behind after ${gaps.filter((g) => g < 0).length} rounds`}>
        <line x1="0" x2="100" y1={y(0)} y2={y(0)} stroke="rgba(255,255,255,.3)" vectorEffect="non-scaling-stroke" />
        <polyline points={gaps.map((g, i) => `${x(i)},${y(g)}`).join(' ')} fill="none" stroke="#257de0" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {gaps.map((g, i) => (g < 0 || i === active) && <path key={i} d={`M${x(i)} ${y(g)}h0`} stroke={g < 0 ? '#f47230' : '#fff'} strokeWidth={i === active ? 9 : 6} strokeLinecap="round" vectorEffect="non-scaling-stroke" />)}
      </svg>
    </div>
  );
}

/* One square per season, filled when the leader at that point went on to win */
export function SeasonCounts({ rows, seasons }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {rows.map((r) => (
        <div key={r.after}>
          <div style={{ display: 'flex', justifyContent: 'space-between', ...small, marginBottom: '5px' }}><span>After {r.after} of races</span><b style={{ color: '#fff', fontSize: '12px' }}>{r.won} of {r.of}</b></div>
          <div style={{ display: 'flex', gap: '3px' }}>
            {seasons.map((year) => {
              const lost = r.seasons_lost.includes(year);
              return <div key={year} title={`${year}: the leader ${lost ? 'did not win' : 'won'}`} style={{ flex: 1, textAlign: 'center', fontSize: '10px', padding: '5px 0', borderRadius: '2px', color: lost ? '#888' : '#fff', background: lost ? 'transparent' : '#1757ac', border: `1px solid ${lost ? 'rgba(255,255,255,.2)' : '#1757ac'}` }}>{year}</div>;
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/* Title chances after each round. entries = [{ id, name, team }], at most five; rounds = title-history rounds */
export function TitleLines({ title, entries, rounds, board }) {
  const box = useRef(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(null);
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const height = 220, left = 34, right = 96, top = 10, bottom = 24;
  const last = rounds.length - 1;
  const chance = (i, id) => rounds[i][board][id] ?? 0;
  const highest = Math.max(...entries.flatMap((e) => rounds.map((_, i) => chance(i, e.id))));
  const max = Math.min(1, Math.max(0.2, Math.ceil(highest * 10) / 10));
  const x = (i) => left + (i / last) * (width - left - right);
  const y = (v) => top + (1 - v / max) * (height - top - bottom);
  const seen = new Set();
  const lines = entries.map((e) => {
    const second = seen.has(e.team); // a team's second driver has the same colour, so the line is dashed
    seen.add(e.team);
    return { ...e, color: getTeamColor(e.team), dash: second ? '5 4' : undefined };
  });
  // keep the names at the line ends from overlapping
  const ends = lines.map((l) => ({ ...l, at: y(chance(last, l.id)) })).sort((a, b) => a.at - b.at);
  ends.forEach((l, i) => { if (i) l.at = Math.max(l.at, ends[i - 1].at + 13); });
  const extra = ends.length ? Math.max(0, ends.at(-1).at - (height - bottom)) : 0;
  const every = Math.ceil(rounds.length / 8);
  const move = (e) => {
    const start = e.currentTarget.getBoundingClientRect().left;
    setActive(Math.min(last, Math.max(0, Math.round(((e.clientX - start - left) / (width - left - right)) * last))));
  };

  return (
    <div style={{ ...S.panel, padding: '16px 18px' }}>
      <div style={{ ...S.panelTitle, marginBottom: '4px' }}>{title}</div>
      <div style={{ ...small, minHeight: '30px', lineHeight: 1.5 }}>
        {active == null ? 'Chance of the title after each round. Top five now.'
          : `${rounds[active].round ? `After round ${rounds[active].round}` : 'Before the season'}: ${[...lines].sort((a, b) => chance(active, b.id) - chance(active, a.id)).map((l) => `${l.name} ${pct(chance(active, l.id))}`).join(', ')}`}
      </div>
      <div ref={box}>
        {width > 0 && (
          <svg width={width} height={height} onMouseMove={move} onMouseLeave={() => setActive(null)} style={{ display: 'block' }} role="img"
            aria-label={`${title}: ${lines.map((l) => `${l.name} from ${pct(chance(0, l.id))} to ${pct(chance(last, l.id))}`).join(', ')}`}>
            {[0, max / 2, max].map((t) => (
              <g key={t}><line x1={left} x2={width - right} y1={y(t)} y2={y(t)} stroke={GRID} /><text x={left - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="#888">{pct(t)}</text></g>
            ))}
            {rounds.map((r, i) => (i % every === 0 || i === last) && !(i !== last && last - i < every && i % every === 0 && i) && <text key={r.round} x={x(i)} y={height - 6} textAnchor="middle" fontSize="10" fill="#888">{r.round ? `R${r.round}` : 'Pre'}</text>)}
            {active != null && <line x1={x(active)} x2={x(active)} y1={top} y2={height - bottom} stroke="rgba(255,255,255,.25)" />}
            {lines.map((l) => (
              <g key={l.id}>
                <polyline points={rounds.map((_, i) => `${x(i)},${y(chance(i, l.id))}`).join(' ')} fill="none" stroke={l.color} strokeWidth="2" strokeDasharray={l.dash} strokeLinejoin="round" />
                <circle cx={x(active ?? last)} cy={y(chance(active ?? last, l.id))} r="4" fill={l.color} stroke="#0c0c0c" strokeWidth="2" />
              </g>
            ))}
            {ends.map((l) => <text key={l.id} x={width - right + 10} y={l.at - extra + 3} fontSize="10" fill="#dedede">{l.name} {pct(chance(last, l.id))}</text>)}
          </svg>
        )}
      </div>
    </div>
  );
}
