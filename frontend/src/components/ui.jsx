import { S, DISPLAY, MONO } from '../constants/styles';
import { getTeamColor } from '../constants/teamColors';
import { getDriverImage } from '../constants/drivers';
import { pct, surname } from '../utils/format';

export function Eyebrow({ children }) {
  return (
    <div style={{ ...S.label, letterSpacing: '3px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
      <span style={{ width: '14px', height: '1px', background: '#E10600', display: 'inline-block', flexShrink: 0 }} />
      {children}
    </div>
  );
}

export function SectionHeader({ eyebrow, title, meta }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '16px', marginBottom: '20px' }}>
      <div>
        <Eyebrow>{eyebrow}</Eyebrow>
        <h2 style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 'clamp(24px, 2.5vw, 36px)', color: '#fff', letterSpacing: '-.5px', lineHeight: 1 }}>{title}</h2>
      </div>
      {meta && <div style={{ fontSize: '10px', color: '#888', textAlign: 'right', lineHeight: 1.8, fontFamily: MONO }}>{meta}</div>}
    </div>
  );
}

/* A short line where something is still to come */
export function Pending({ title, children }) {
  return (
    <div style={{ ...S.panel, padding: '28px 24px' }}>
      <div style={{ ...S.panelTitle, color: '#888', marginBottom: '6px' }}>{title}</div>
      <div style={{ fontSize: '12px', lineHeight: 1.7, color: '#888' }}>{children}</div>
    </div>
  );
}

const cell = { padding: '10px 12px', fontSize: '12px', color: '#888', borderBottom: '1px solid rgba(255,255,255,.025)' };

/* First column is text, the others are numbers. A cell is a value or { v, color }. */
export function Table({ head, rows }) {
  const align = (i) => ({ textAlign: i ? 'right' : 'left' });
  return (
    <div style={{ ...S.panel, overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>{head.map((h, i) => <th key={h} style={{ ...S.label, ...align(i), fontSize: '8px', letterSpacing: '1.2px', padding: '10px 12px', background: '#101010', borderBottom: '1px solid rgba(255,255,255,.055)' }}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((c, i) => {
                const { v, color } = c !== null && typeof c === 'object' ? c : { v: c };
                return <td key={i} style={{ ...cell, ...align(i), ...(i ? { fontFamily: MONO, whiteSpace: 'nowrap' } : { minWidth: '112px' }), color: color ?? (i ? '#dedede' : '#888') }}>{v}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Avatar({ id, team, size = 24 }) {
  const color = getTeamColor(team || '');
  const src = getDriverImage(id);
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', flexShrink: 0, background: `${color}22` }}>
      {src && (
        <img src={src} alt="" onError={e => { e.currentTarget.style.display = 'none'; }}
          style={{ width: '110%', height: '140%', maxWidth: 'none', objectFit: 'cover', objectPosition: 'top center', marginLeft: '-5%', marginTop: '-8%' }} />
      )}
    </div>
  );
}

/* Three drivers in podium order: 2nd, 1st, 3rd. items = [{ driver_id, constructor_id, note }] from 1st to 3rd. */
export function PodiumCards({ items }) {
  return (
    <div style={{ display: 'flex', gap: '6px', background: 'rgba(255,255,255,.025)', border: '1px solid rgba(255,255,255,.055)', borderRadius: '3px', padding: '6px' }}>
      {[1, 0, 2].map((i) => {
        const { driver_id, constructor_id, note } = items[i];
        const first = i === 0;
        return (
          <div key={driver_id} style={{
            flex: first ? 1.25 : 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center',
            padding: first ? '18px 8px 14px' : '14px 8px 12px', background: first ? 'rgba(225,6,0,.04)' : '#0e0e0e',
            borderTop: first ? '2px solid #E10600' : '2px solid rgba(255,255,255,.04)', borderRadius: '2px',
          }}>
            <div style={{ fontSize: '9px', fontWeight: 700, letterSpacing: '2px', color: first ? '#E10600' : '#888', marginBottom: '10px' }}>P{i + 1}</div>
            <Avatar id={driver_id} team={constructor_id} size={44} />
            <div style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: first ? '17px' : '14px', color: '#fff', marginTop: '10px', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>{surname(driver_id)}</div>
            {note && <div style={{ marginTop: '4px', fontSize: '10px', fontFamily: MONO, color: '#888', textAlign: 'center' }}>{note}</div>}
          </div>
        );
      })}
    </div>
  );
}

/* Chance of a title, with the range of points it comes from */
export function ForecastPanel({ title, rows, nameKey, idKey, tooClose }) {
  const top = rows[0]?.chance || 1;
  return (
    <div style={S.panel}>
      <div style={S.panelHead}>
        <div style={S.panelTitle}>{title}</div>
        <span style={S.chip(tooClose ? 'red' : 'muted')}>{tooClose ? 'Too close to call' : 'Chance of title'}</span>
      </div>
      {rows.map((r, i) => (
        <div key={r[idKey]} style={{ display: 'grid', gridTemplateColumns: '34px minmax(0, 1fr) 52px', gap: '10px', alignItems: 'center', padding: '11px 18px 11px 14px', borderBottom: '1px solid rgba(255,255,255,.02)' }}>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: '16px', color: i === 0 ? '#E10600' : i < 3 ? '#dedede' : '#666', textAlign: 'center' }}>{i + 1}</div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '0 10px' }}>
              <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: '15px', color: '#fff' }}>{r[nameKey]}</span>
              <span style={{ fontSize: '10px', color: '#888', fontFamily: MONO, whiteSpace: 'nowrap' }}>{r.low}–{r.high} pts</span>
            </div>
            <div style={{ height: '2px', background: 'rgba(255,255,255,.055)', marginTop: '6px' }}>
              <div style={{ height: '100%', background: getTeamColor(r.constructor_name), width: `${(r.chance / top) * 100}%` }} />
            </div>
          </div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: '18px', color: '#fff', textAlign: 'right' }}>
            {pct(r.chance)}
          </div>
        </div>
      ))}
    </div>
  );
}
