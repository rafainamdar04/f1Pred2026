import { useApi } from '../hooks/useApi';

const S = {
  wrap: { maxWidth: '1180px', margin: '0 auto', padding: '0 48px' },
  card: { background: '#0c0c0c', border: '1px solid rgba(255,255,255,.055)', borderRadius: '3px' },
};

function SectionHeader({ eyebrow, title, meta }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: '20px' }}>
      <div>
        <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '3px', textTransform: 'uppercase', color: '#444', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ width: '14px', height: '1px', background: '#E10600', display: 'inline-block' }} />
          {eyebrow}
        </div>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 'clamp(24px, 2.5vw, 36px)', color: '#fff', letterSpacing: '-.5px', lineHeight: 1 }}>{title}</div>
      </div>
      {meta && <div style={{ fontSize: '10px', color: '#444', textAlign: 'right', lineHeight: 1.8, fontFamily: "'DM Mono', monospace" }}>{meta}</div>}
    </div>
  );
}

/* ── Last season: predictions published before each race ── */
function PublishedSeason() {
  const { data: seasons } = useApi('/api/seasons');
  const year = seasons?.past?.[0];
  const { data: past } = useApi(year ? `/api/${year}/metrics` : null);
  if (!past?.rounds?.length) return null;
  const n = past.rounds.length;
  const cards = [
    { mode: 'prequali', title: 'Before qualifying' },
    { mode: 'postquali', title: 'After qualifying' },
  ].map(({ mode, title }) => ({ title, m: past.overall?.[mode] ?? {} }));
  return (
    <div style={{ marginBottom: '36px' }}>
      <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '3px', textTransform: 'uppercase', color: '#444', marginBottom: '6px' }}>
        {year} season: predictions published before each race
      </div>
      <div style={{ fontSize: '11px', color: '#555', marginBottom: '14px' }}>
        {n} races with both predictions frozen before the start. They came from the first version of the site, which predicted a full finishing order.
      </div>
      <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
        {cards.map(({ title, m }) => (
          <div key={title} style={{ ...S.card, padding: '18px 20px' }}>
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '15px', color: '#fff', marginBottom: '10px' }}>{title}</div>
            <div style={{ display: 'flex', gap: '24px', fontFamily: "'DM Mono', monospace", fontSize: '12px', color: '#888' }}>
              <span>Top 3: <b style={{ color: '#fff' }}>{((m.top3_hit ?? 0) * 100).toFixed(0)}%</b></span>
              <span>NDCG: <b style={{ color: '#fff' }}>{(m.ndcg ?? 0).toFixed(2)}</b></span>
              <span>Error: <b style={{ color: '#fff' }}>{(m.mae ?? 0).toFixed(1)} places</b></span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Tables ── */
const th = { fontSize: '8px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#888', padding: '10px 12px', fontWeight: 600, background: '#101010', borderBottom: '1px solid rgba(255,255,255,.055)', textAlign: 'right' };
const td = { padding: '10px 12px', fontSize: '12px', color: '#888', borderBottom: '1px solid rgba(255,255,255,.025)' };
const num = { textAlign: 'right', fontFamily: "'DM Mono', monospace" };
const note = { fontSize: '12px', lineHeight: 1.7, color: '#888', marginBottom: '20px', maxWidth: '720px' };

const METRICS = [
  { key: 'drivers', label: 'Podium drivers correct, of 3' },
  { key: 'exact', label: 'Exact positions correct, of 3' },
  { key: 'log_loss', label: 'Log loss', lowerIsBetter: true },
];

const signed = (v, digits = 2) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(digits)}`;
const range = (x, digits = 2) => `${signed(x.low, digits)} to ${signed(x.high, digits)}`;
// coloured only when the 95% range leaves out zero
const verdict = (x, lowerIsBetter) => {
  if (x.low <= 0 && x.high >= 0) return '#dedede';
  return (x.value > 0) !== Boolean(lowerIsBetter) ? '#34d058' : '#E10600';
};

/* ── This season: frozen podiums against the results ── */
function LiveScore({ score }) {
  const names = (ids) => ids.map(id => id.split('_').pop().toUpperCase()).join(' · ');
  return (
    <div style={{ marginBottom: '52px' }}>
      <div style={{ ...S.card, padding: '28px 24px', marginBottom: '12px' }}>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 'clamp(32px, 4vw, 52px)', color: '#fff', lineHeight: 1, letterSpacing: '-1px', marginBottom: '10px' }}>{score.message}</div>
        <div style={{ fontSize: '12px', lineHeight: 1.7, color: '#888' }}>
          Two podiums are saved after each qualifying and frozen when the race starts: the model&apos;s, and one from qualifying position only. After every race both are scored here.
          {score.missed.length > 0 && ` Not scored, because no prediction was made in time: round ${score.missed.join(', ')}.`}
        </div>
      </div>
      {score.average && (
        <div style={{ ...S.card, overflowX: 'auto', marginBottom: '12px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr><th style={{ ...th, textAlign: 'left' }}>Average per race</th><th style={th}>Model</th><th style={th}>Qualifying only</th></tr></thead>
            <tbody>
              {METRICS.map(({ key, label }) => (
                <tr key={key}>
                  <td style={td}>{label}</td>
                  <td style={{ ...td, ...num, color: '#fff' }}>{score.average.model[key].toFixed(2)}</td>
                  <td style={{ ...td, ...num, color: '#dedede' }}>{score.average.baseline[key].toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {score.rounds.length > 0 && (
        <div style={{ ...S.card, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr>{['Race', 'Actual podium', 'Model', 'Right', 'Qualifying only', 'Right'].map((h, i) => <th key={i} style={{ ...th, textAlign: 'left' }}>{h}</th>)}</tr></thead>
            <tbody>
              {score.rounds.map(r => (
                <tr key={r.round}>
                  <td style={{ ...td, color: '#dedede', whiteSpace: 'nowrap' }}>{r.name.replace('Grand Prix', 'GP')}</td>
                  <td style={{ ...td, color: '#fff', whiteSpace: 'nowrap' }}>{names(r.actual)}</td>
                  <td style={{ ...td, whiteSpace: 'nowrap' }}>{names(r.model.podium)}</td>
                  <td style={{ ...td, color: '#dedede' }}>{r.model.drivers}/3</td>
                  <td style={{ ...td, whiteSpace: 'nowrap' }}>{names(r.baseline.podium)}</td>
                  <td style={{ ...td, color: '#dedede' }}>{r.baseline.drivers}/3</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── Past seasons, averages only ── */
function BackgroundCheck() {
  const { data } = useApi('/api/podium-check');
  if (!data) return null;
  const [first, last] = [data.seasons[0], data.seasons.at(-1)];
  return (
    <div style={{ marginBottom: '52px' }}>
      <SectionHeader eyebrow="Background check" title="Model vs Qualifying Only" />
      <div style={note}>
        {data.races} races from {first} to {last}, each predicted by a model fitted only on earlier races. These were not published before
        those races. Log loss judges the chances themselves: lower is better. A difference is coloured only when its 95% range leaves out zero.
      </div>
      <div style={{ ...S.card, overflowX: 'auto', marginBottom: '28px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={{ ...th, textAlign: 'left' }}>Average per race</th><th style={th}>Model</th><th style={th}>Qualifying only</th><th style={th}>Difference</th><th style={th}>95% range</th></tr></thead>
          <tbody>
            {METRICS.map(({ key, label, lowerIsBetter }) => (
              <tr key={key}>
                <td style={td}>{label}</td>
                <td style={{ ...td, ...num, color: '#fff' }}>{data.model[key].value.toFixed(2)}</td>
                <td style={{ ...td, ...num, color: '#dedede' }}>{data.baseline[key].value.toFixed(2)}</td>
                <td style={{ ...td, ...num, color: verdict(data.difference[key], lowerIsBetter) }}>{signed(data.difference[key].value)}</td>
                <td style={{ ...td, ...num, whiteSpace: 'nowrap' }}>{range(data.difference[key])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={note}>What each input adds: the model fitted again without it. A higher log loss means the input was helping.</div>
      <div style={{ ...S.card, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={{ ...th, textAlign: 'left' }}>Input removed</th><th style={th}>Change in log loss</th><th style={th}>95% range</th></tr></thead>
          <tbody>
            {data.without.map(row => (
              <tr key={row.input}>
                <td style={td}>{row.label}</td>
                <td style={{ ...td, ...num, color: verdict(row.log_loss, true) }}>{signed(row.log_loss.value, 3)}</td>
                <td style={{ ...td, ...num, whiteSpace: 'nowrap' }}>{range(row.log_loss, 3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ── Main ── */
export function ModelReport() {
  const { data: score, loading } = useApi('/api/podium-score');

  if (loading) {
    return (
      <div style={{ ...S.wrap, padding: '56px 48px' }}>
        {[1,2,3].map(i => (
          <div key={i} style={{ height: '80px', background: '#101010', borderRadius: '3px', marginBottom: '16px', animation: 'pulse 2s infinite' }} />
        ))}
      </div>
    );
  }

  return (
    <div style={S.wrap}>
      <div style={{ padding: '56px 0 80px' }}>
        <SectionHeader eyebrow={`${score?.season ?? ''} season`} title="Podium Model vs Qualifying" meta="Updated after every race" />
        {score && <LiveScore score={score} />}
        <BackgroundCheck />
        <PublishedSeason />
      </div>
    </div>
  );
}
