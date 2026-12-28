import { useEffect, useState } from 'react';
import { useCountdown } from '../hooks/useCountdown';
import { LABEL, T } from '../constants/styles';
import { getPlace } from '../constants/places';
import { fmtClock, fmtDay } from '../utils/format';

/* One split-flap tile. The old character folds down over the new one. */
function Flap({ char, still }) {
  const [tile, setTile] = useState({ now: char, before: char, flips: 0 });
  if (tile.now !== char) setTile({ now: char, before: tile.now, flips: tile.flips + 1 });
  const flip = tile.flips > 0 && !still;
  const before = flip ? tile.before : tile.now;
  return (
    <span className="flap">
      <span className="half up"><b>{tile.now}</b></span>
      <span className="half dn"><b>{before}</b></span>
      <span key={`f${tile.flips}`} className={`half up fold${flip ? ' flip' : ''}`}><b>{before}</b></span>
      <span key={`l${tile.flips}`} className={`half dn land${flip ? ' flip' : ''}`}><b>{tile.now}</b></span>
    </span>
  );
}

function Flaps({ value, size, still }) {
  const chars = value == null ? ['–', '–'] : String(value).padStart(2, '0').split('');
  return (
    <span aria-hidden="true" style={{ display: 'inline-flex', gap: '.04em', fontFamily: LABEL, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: '#f4f4f4', lineHeight: 1, fontSize: size }}>
      {chars.map((c, i) => <Flap key={chars.length - i} char={c} still={still} />)}
    </span>
  );
}

const RIFFLE = 9; // the day tiles start this many days high and flip down to the real number

export function Countdown({ race, paused, waiting }) {
  const left = useCountdown(race.race_start_utc);
  const [extra, setExtra] = useState(paused ? 0 : RIFFLE);
  useEffect(() => {
    if (waiting || paused || extra === 0) return;
    const timer = setTimeout(() => setExtra(extra - 1), 340);
    return () => clearTimeout(timer);
  }, [waiting, paused, extra]);

  const started = new Date(race.race_start_utc).getTime() <= Date.now();
  const place = getPlace(race.name);
  const small = [['hours', left?.hours], ['minutes', left?.minutes], ...(paused ? [] : [['seconds', left?.seconds]])];
  return (
    <>
      <h1 style={T.l}>{place}</h1>
      {started ? <p style={T.sub}>Under way, or waiting for the result.</p> : (
        <>
          {left && <p style={T.hidden}>{place} Grand Prix starts in {left.days} {left.days === 1 ? 'day' : 'days'}, {left.hours} hours and {left.minutes} minutes.</p>}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '16px' }}>
            <Flaps value={left && left.days + (paused ? 0 : extra)} size="clamp(144px, 14vw, 176px)" still={paused} />
            <span aria-hidden="true" style={{ ...T.label, fontSize: '20px', color: '#fff', paddingBottom: '8px' }}>{left?.days === 1 ? 'day' : 'days'}</span>
          </div>
          <div aria-hidden="true" style={{ display: 'flex', gap: '16px' }}>
            {small.map(([unit, value]) => (
              <div key={unit} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <Flaps value={value} size="44px" still={paused} />
                <span style={{ ...T.label, fontSize: '16px', color: '#c4c4c4' }}>{unit}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <p style={{ ...T.label, fontSize: '20px', lineHeight: 1.4, color: '#fff' }}>{fmtDay(race.race_start_utc)}, {fmtClock(race.race_start_utc)} your time</p>
    </>
  );
}
