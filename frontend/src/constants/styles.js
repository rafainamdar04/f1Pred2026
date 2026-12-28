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
