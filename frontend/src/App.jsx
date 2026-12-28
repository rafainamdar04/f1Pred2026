import { useCallback, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Home } from './pages/Home';
import { Explore } from './pages/Explore';
import { Footer, Header } from './components/Layout';
import { Intro } from './components/Intro';

// pages the site no longer has, and the closest one it does
const MOVED = {
  '/drivers': '/', '/drivers/:driverId': '/', '/race': '/#races', '/archive': '/#races',
  '/research': '/explore', '/model': '/explore', '/method': '/explore#how',
};

const SEEN = 'intro-seen';
const seen = () => { try { return sessionStorage.getItem(SEEN) !== null; } catch { return false; } };
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Site() {
  const { pathname, hash } = useLocation();
  const [paused, setPaused] = useState(calm);
  const [intro, setIntro] = useState(() => pathname === '/' && !hash && !calm() && !seen()); // once per visit, on Home
  const endIntro = useCallback(() => {
    try { sessionStorage.setItem(SEEN, '1'); } catch { /* storage is blocked: the intro plays again next time */ }
    setIntro(false);
  }, []);

  return (
    <>
      {intro && <Intro onDone={endIntro} />}
      <div className={paused ? 'still' : undefined} inert={intro}>
        <Header />
        <Routes>
          <Route path="/" element={<Home paused={paused} waiting={intro} />} />
          <Route path="/race/:round" element={<Home paused={paused} waiting={intro} />} />
          <Route path="/explore" element={<Explore />} />
          {Object.entries(MOVED).map(([from, to]) => <Route key={from} path={from} element={<Navigate to={to} replace />} />)}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Footer paused={paused} onPause={() => setPaused(!paused)} />
      </div>
    </>
  );
}

export default function App() {
  return <Router><Site /></Router>;
}
