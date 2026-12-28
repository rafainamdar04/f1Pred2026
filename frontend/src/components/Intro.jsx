import { useEffect, useState } from 'react';
import { LABEL, RED, T } from '../constants/styles';

/* Loading screen: five start lights fill, go out, and the car drives off. Times in ms. */
const LOAD = 2600, HOLD = 3000, GO = 3250, OUT = 4150, END = 4500;

export function Intro({ onDone }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const passed = Math.max(0, now - start);
      if (passed >= END) return onDone();
      setT(passed);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [onDone]);

  const percent = Math.min(100, Math.floor((t / LOAD) * 100));
  const lit = t >= HOLD ? 0 : Math.floor(percent / 20);
  const drive = Math.min(1, Math.max(0, (t - GO) / (OUT - GO))) ** 2.4;
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 10, background: '#070707', color: '#fff', overflow: 'hidden', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', gap: 'clamp(36px, 7vh, 64px)', transition: 'opacity .35s ease-out', opacity: t >= OUT ? 0 : 1,
    }}>
      {t < GO ? (
        <>
          <div className="gantry" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="lamps">
                {[0, 1].map((k) => (
                  <div key={k} style={{ width: 'clamp(28px, 6vw, 50px)', aspectRatio: 1, borderRadius: '50%', background: n <= lit ? '#ff1a0d' : '#2b0f0e', boxShadow: n <= lit ? '0 0 28px 4px rgba(255,26,13,.55)' : 'none' }} />
                ))}
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '18px' }}>
            <div role="progressbar" aria-label="Loading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
              style={{ ...T.label, fontWeight: 600, fontSize: 'clamp(56px, 9vw, 96px)', lineHeight: 1 }}>{percent}%</div>
            <div aria-hidden="true" style={{ display: 'flex', gap: '4px' }}>
              {Array.from({ length: 20 }, (_, k) => <span key={k} style={{ width: 'clamp(9px, 1.6vw, 16px)', height: '12px', background: k < percent / 5 ? RED : '#26262a' }} />)}
            </div>
          </div>
          <button type="button" onClick={onDone} style={{ ...T.textButton, fontFamily: LABEL, fontSize: '17px', position: 'absolute', top: '16px', right: '24px', padding: '0 4px' }}>Skip</button>
        </>
      ) : (
        <div className="zoom" aria-hidden="true" style={{ transform: `translateX(calc(${drive.toFixed(4)} * (100% + 616px)))` }}><div className="car" /></div>
      )}
    </div>
  );
}
