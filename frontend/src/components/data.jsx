import { RED, T } from '../constants/styles';

/* A name with its team colour */
export function Named({ color, children }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
      <span aria-hidden="true" style={{ flex: 'none', width: '8px', height: '8px', background: color }} />{children}
    </span>
  );
}

/* cols = [{ label, width, right, header, hideLabel, style }]; header marks the column that names the row. rows = [{ key, cells }] */
export function DataTable({ cols, rows, minWidth }) {
  const cell = (c) => ({ padding: '8px 0', textAlign: c.right ? 'right' : 'left', borderBottom: '1px solid #242424', fontWeight: 400, fontSize: '16px', lineHeight: '24px', color: '#fff' });
  return (
    <table style={{ ...T.label, borderCollapse: 'separate', borderSpacing: 0, width: '100%', minWidth }}>
      <thead>
        <tr>{cols.map((c) => <th key={c.label} scope="col" style={{ ...cell(c), paddingTop: 0, color: '#b4b4b4', width: c.width }}>{c.hideLabel ? <span style={T.hidden}>{c.label}</span> : c.label}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map(({ key, cells }) => (
          <tr key={key}>
            {cells.map((value, i) => {
              const Cell = cols[i].header ? 'th' : 'td';
              return <Cell key={cols[i].label} scope={cols[i].header ? 'row' : undefined} style={{ ...cell(cols[i]), ...cols[i].style }}>{value}</Cell>;
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* Horizontal bars. rows = [{ label, value, text, parts }]; parts = [{ value, color }] splits a bar */
export function Bars({ rows, max, labelWidth, height = 16, strong }) {
  const width = (v) => `${Math.min(100, Math.max(0, (v / max) * 100))}%`;
  const bold = { ...T.label, fontWeight: 600, color: '#fff' };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: strong ? '8px' : '7px' }}>
      {rows.map((r) => (
        <div key={r.label} style={{ display: 'grid', gridTemplateColumns: `${labelWidth}px minmax(0, 1fr) 44px`, gap: '12px', alignItems: 'center', fontSize: '16px' }}>
          <span style={strong ? bold : { color: '#c4c4c4' }}>{r.label}</span>
          <span style={{ height, background: '#1b1b1b', display: 'flex', gap: '1px' }}>
            {(r.parts ?? [{ value: r.value, color: RED }]).map((p) => <span key={p.color} style={{ width: width(p.value), background: p.color }} />)}
          </span>
          <span style={{ ...bold, textAlign: 'right' }}>{r.text}</span>
        </div>
      ))}
    </div>
  );
}
