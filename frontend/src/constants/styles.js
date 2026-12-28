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

/* Grid to Glory design. Five text sizes: 16 20 28 44 64. Spacing in steps of 8. */
export const HEADING = "'Glicker Expanded', 'Glicker', 'Unbounded', sans-serif";
export const LABEL = "'Agrandir', 'PP Agrandir', 'Familjen Grotesk', sans-serif";
export const RED = '#E10600';

const heading = { fontFamily: HEADING, fontWeight: 700, letterSpacing: '-.02em', color: '#fff', textWrap: 'balance' };
export const T = {
  xl: { ...heading, fontSize: 'clamp(40px, 5vw, 64px)', lineHeight: 1.1 },
  l: { ...heading, fontSize: 'clamp(28px, 3.5vw, 44px)', lineHeight: 1.15 },
  m: { ...heading, fontSize: 'clamp(22px, 2.2vw, 28px)', lineHeight: 1.25 },
  sub: { fontFamily: LABEL, fontWeight: 600, fontSize: '20px', lineHeight: 1.3, color: '#fff' },
  lead: { fontSize: '20px', lineHeight: 1.5, color: '#e6e6e6', maxWidth: '52ch' },
  small: { fontSize: '16px', lineHeight: 1.5, fontWeight: 400, color: '#c4c4c4', maxWidth: '64ch' },
  label: { fontFamily: LABEL, fontVariantNumeric: 'tabular-nums' },
  wrap: { width: '100%', maxWidth: '1248px', margin: '0 auto', paddingLeft: '24px', paddingRight: '24px' },
  textButton: {
    fontFamily: LABEL, background: 'none', border: 0, padding: 0, minHeight: '44px', fontSize: '16px', color: '#fff',
    textDecoration: 'underline', textUnderlineOffset: '.3em', cursor: 'pointer',
  },
  hidden: { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' },
};
