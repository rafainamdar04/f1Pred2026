export const DISPLAY = "'Barlow Condensed', sans-serif";
export const MONO = "'DM Mono', monospace";
const line = '1px solid rgba(255,255,255,.055)';

const CHIPS = {
  red: { background: 'rgba(225,6,0,.1)', color: '#E10600', border: '1px solid rgba(225,6,0,.2)' },
  grn: { background: 'rgba(52,208,88,.08)', color: '#34d058', border: '1px solid rgba(52,208,88,.2)' },
  amb: { background: 'rgba(245,158,11,.08)', color: '#F59E0B', border: '1px solid rgba(245,158,11,.2)' },
  muted: { background: 'rgba(255,255,255,.04)', color: '#888', border: line },
};

export const S = {
  wrap: { maxWidth: '1180px', margin: '0 auto', padding: '0 48px' },
  panel: { background: '#0c0c0c', border: line, borderRadius: '3px', overflow: 'hidden' },
  panelHead: { padding: '14px 20px', borderBottom: line, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' },
  panelTitle: { fontFamily: DISPLAY, fontWeight: 800, fontSize: '16px', color: '#fff' },
  label: { fontSize: '9px', fontWeight: 600, letterSpacing: '2px', textTransform: 'uppercase', color: '#888' },
  text: { fontSize: '13px', lineHeight: 1.75, color: '#888', maxWidth: '760px' },
  chip: (variant) => ({
    display: 'inline-flex', alignItems: 'center', fontSize: '9px', fontWeight: 600, letterSpacing: '2px', textTransform: 'uppercase',
    padding: '3px 8px', borderRadius: '2px', whiteSpace: 'nowrap', ...(CHIPS[variant] ?? CHIPS.muted),
  }),
};
