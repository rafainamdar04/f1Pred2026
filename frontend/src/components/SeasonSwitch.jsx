import { useApi } from '../hooks/useApi';
import { useSeason } from '../hooks/useSeason';

// Current season first, then past seasons whose predictions the site published.
export function SeasonSwitch({ onChange }) {
  const { data: seasons } = useApi('/api/seasons');
  const { season, setSeason } = useSeason();
  if (!seasons?.past?.length) return null;

  const options = [{ year: seasons.current, value: null }, ...seasons.past.map(year => ({ year, value: String(year) }))];
  return (
    <div style={{ display: 'flex', gap: '4px' }}>
      {options.map(({ year, value }) => {
        const active = (season ?? null) === value;
        return (
          <button
            key={year}
            type="button"
            onClick={() => { setSeason(value); onChange?.(value); }}
            style={{
              fontFamily: "'DM Mono', monospace", fontSize: '11px', padding: '6px 12px', borderRadius: '3px',
              cursor: 'pointer', border: '1px solid rgba(255,255,255,.08)',
              background: active ? 'rgba(225,6,0,.12)' : 'transparent',
              color: active ? '#fff' : '#555',
            }}
          >
            {year}
          </button>
        );
      })}
    </div>
  );
}
