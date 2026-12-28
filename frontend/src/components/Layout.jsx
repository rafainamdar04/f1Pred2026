import { Link, useLocation } from 'react-router-dom';
import { HEADING, T } from '../constants/styles';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/#races', label: 'Races' },
  { to: '/explore', label: 'Explore' },
];

export function Header() {
  const { pathname } = useLocation();
  const current = pathname === '/explore' ? '/explore' : '/';
  return (
    <header style={{ ...T.wrap, paddingTop: '16px', paddingBottom: '16px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 32px' }}>
      <Link to="/" style={{ fontFamily: HEADING, fontWeight: 700, letterSpacing: '-.02em', fontSize: '20px', color: '#fff', textDecoration: 'none', padding: '8px 0', whiteSpace: 'nowrap' }}>Grid to Glory</Link>
      <nav className="nav" aria-label="Main" style={{ ...T.label, display: 'flex', gap: '32px' }}>
        {NAV_LINKS.map(({ to, label }) => (
          <Link key={to} to={to} aria-current={to === current ? 'page' : undefined} style={{ padding: '12px 0', fontSize: '16px', fontWeight: 500 }}>{label}</Link>
        ))}
      </nav>
    </header>
  );
}

export function Footer({ paused, onPause }) {
  return (
    <>
      <footer style={{ ...T.wrap, paddingTop: '32px', paddingBottom: '32px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px 32px' }}>
        <p style={T.small}>Made by Rafa Inamdar. Unofficial. Results from the Jolpica F1 API.</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: '32px' }}>
          <a href="https://github.com/rafainamdar04/f1Pred2026" style={{ ...T.label, fontSize: '16px', padding: '10px 0' }}>Code on GitHub</a>
          <button type="button" onClick={onPause} style={T.textButton}>{paused ? 'Play motion' : 'Pause motion'}</button>
        </div>
      </footer>
      <div className="track" aria-hidden="true"><div className="lap"><div className="car" /></div></div>
    </>
  );
}
