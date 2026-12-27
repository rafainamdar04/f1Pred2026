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

/* ── Alpha bar explainer ── */
function AlphaPanel({ alpha, rounds }) {
  const histPct = ((1 - alpha) * 100).toFixed(0);
  const qualiPct = (alpha * 100).toFixed(0);
  const driversScored = rounds.length > 0 ? 22 : 0;

  const verdict = `The post-qualifying model gets ${qualiPct}% of its split gain from qualifying position and time gap, and ${histPct}% from form, team and circuit history. Before qualifying it uses history only.`;

  return (
    <div className="m-stack" style={{
      ...S.card, padding: '24px 28px', marginBottom: '20px',
      display: 'grid', gridTemplateColumns: '1fr 280px', gap: '32px', alignItems: 'center',
    }}>
      <div>
        <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '3px', textTransform: 'uppercase', color: '#444', marginBottom: '6px' }}>
          Feature Weight · What the post-qualifying model relies on
        </div>
        {/* Bar */}
        <div style={{ height: '8px', background: '#070707', borderRadius: '4px', overflow: 'hidden', display: 'flex', margin: '14px 0 10px' }}>
          <div style={{ height: '100%', background: '#3671C6', borderRadius: '4px 0 0 4px', width: `${histPct}%`, transition: 'width 1s ease' }} />
          <div style={{ height: '100%', background: '#E10600', borderRadius: '0 4px 4px 0', width: `${qualiPct}%`, transition: 'width 1s ease' }} />
        </div>
        {/* Legend */}
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          {[
            { color: '#3671C6', label: `Form & history (${histPct}%)` },
            { color: '#E10600', label: `Qualifying (${qualiPct}%)` },
          ].map(item => (
            <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10px', color: '#888' }}>
              <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: item.color }} />
              {item.label}
            </div>
          ))}
        </div>
        <div style={{ fontSize: '12px', lineHeight: 1.7, color: '#888', marginTop: '16px' }}>{verdict}</div>
      </div>
      {/* Num cards */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
        {[
          { val: `${histPct}%`, lbl: 'History', color: '#3671C6' },
          { val: `${qualiPct}%`, lbl: 'Qualifying', color: '#E10600' },
          { val: rounds.length, lbl: 'Rounds scored' },
          { val: driversScored, lbl: 'Drivers scored' },
        ].map(c => (
          <div key={c.lbl} style={{ background: '#101010', border: '1px solid rgba(255,255,255,.055)', borderRadius: '2px', padding: '14px 16px' }}>
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: '32px', lineHeight: 1, marginBottom: '4px', color: c.color || '#dedede' }}>{c.val}</div>
            <div style={{ fontSize: '8px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#444' }}>{c.lbl}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Accuracy timeline ── */
function AccuracyTimeline({ rounds }) {
  const getDotClass = (top3) => {
    if (top3 >= 0.66) return { bg: 'rgba(52,208,88,.12)', border: 'rgba(52,208,88,.5)', color: '#34d058' };
    if (top3 >= 0.33) return { bg: 'rgba(245,158,11,.12)', border: 'rgba(245,158,11,.5)', color: '#F59E0B' };
    return { bg: 'rgba(225,6,0,.12)', border: 'rgba(225,6,0,.4)', color: '#E10600' };
  };

  return (
    <div style={{ ...S.card, padding: '24px 28px', marginBottom: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: '20px' }}>
        <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '3px', textTransform: 'uppercase', color: '#444' }}>Per-Round Accuracy</div>
        <div style={{ display: 'flex', gap: '16px' }}>
          {[
            { color: '#34d058', label: 'Hit ≥ 66%' },
            { color: '#F59E0B', label: '33–66%' },
            { color: '#E10600', label: '<33%' },
          ].map(item => (
            <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '9px', color: '#444' }}>
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: item.color + '30', border: `1.5px solid ${item.color}` }} />
              {item.label}
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', position: 'relative', padding: '4px 0', overflowX: 'auto' }}>
        {/* connector line */}
        <div style={{ position: 'absolute', left: '14px', right: '14px', top: '50%', height: '1px', background: 'rgba(255,255,255,.10)', zIndex: 0 }} />
        {rounds.map((r, i) => {
          const top3 = r.prequali?.top3_hit ?? 0;
          const dc = getDotClass(top3);
          return (
            <div key={r.round} style={{ flex: '1 0 28px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', cursor: 'pointer', position: 'relative', zIndex: 1 }}>
              <div style={{
                width: '28px', height: '28px', borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '9px', fontWeight: 700, fontFamily: "'Barlow Condensed', sans-serif",
                background: dc.bg, border: `2px solid ${dc.border}`, color: dc.color,
                transition: 'transform .2s',
                title: `R${r.round}: ${(top3 * 100).toFixed(0)}%`,
              }}>
                {String(r.round).padStart(2, '0')}
              </div>
              <div style={{ fontSize: '8px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#444' }}>R{r.round}</div>
            </div>
          );
        })}
        {/* Future placeholders */}
        {[...Array(Math.max(0, 8 - rounds.length))].map((_, i) => (
          <div key={`fut-${i}`} style={{ flex: '1 0 28px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', position: 'relative', zIndex: 1 }}>
            <div style={{ width: '28px', height: '28px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '9px', fontFamily: "'Barlow Condensed', sans-serif", background: '#070707', border: '2px solid rgba(255,255,255,.055)', color: '#444' }}>
              {String(rounds.length + i + 1).padStart(2, '0')}
            </div>
            <div style={{ fontSize: '8px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#444' }}>R{rounds.length + i + 1}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Last season: predictions published before each race ── */
function PublishedSeason() {
  const { data: seasons } = useApi('/api/seasons');
  const year = seasons?.past?.[0];
  const { data: past } = useApi(year ? `/api/${year}/metrics` : null);
  if (!past || past.source !== 'live' || !past.rounds?.length) return null;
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
        {n} races with both predictions frozen before the start. Not a backtest: these were on the site at the time.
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

/* ── Backtest against simple methods ── */
const METRICS = [
  { key: 'top3_hit', label: 'Top-3 overlap', fmt: v => `${(v * 100).toFixed(1)}%` },
  { key: 'p1_hit', label: 'Winner correct', fmt: v => `${(v * 100).toFixed(1)}%` },
  { key: 'ndcg', label: 'NDCG@10', fmt: v => v.toFixed(3) },
  { key: 'mae', label: 'Mean position error', fmt: v => v.toFixed(2), lowerIsBetter: true },
];

const COMPARISONS = [
  { title: 'Race, before qualifying', model: 'prequali', modelLabel: 'Model', baseline: 'form_baseline', baselineLabel: 'Recent points' },
  { title: 'Race, after qualifying', model: 'postquali', modelLabel: 'Model', baseline: 'quali_order_baseline', baselineLabel: 'Qualifying order', reference: 'grid_baseline', referenceLabel: 'Official grid' },
  { title: 'Qualifying order', model: 'qualifying', modelLabel: 'Qualifying model', baseline: 'quali_form_baseline', baselineLabel: 'Recent qualifying form', first: 'Pole correct', quali: true },
];

function ComparisonTable({ comparison, scores }) {
  const model = scores[comparison.model];
  const baseline = scores[comparison.baseline];
  const reference = scores[comparison.reference];
  if (!model || !baseline) return null;
  const th = { fontSize: '8px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#888', padding: '10px 12px', fontWeight: 600, background: '#101010', borderBottom: '1px solid rgba(255,255,255,.055)' };
  const td = { padding: '10px 12px', fontSize: '12px', color: '#888', borderBottom: '1px solid rgba(255,255,255,.025)' };
  const num = { textAlign: 'right', fontFamily: "'DM Mono', monospace", whiteSpace: 'nowrap' };

  return (
    <div style={{ ...S.card, overflow: 'hidden' }}>
      <div style={{ padding: '14px 12px', fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '16px', color: '#fff' }}>{comparison.title}</div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={{ ...th, textAlign: 'left' }}>Metric</th>
            <th style={{ ...th, textAlign: 'right' }}>{comparison.modelLabel}</th>
            <th style={{ ...th, textAlign: 'right' }}>{comparison.baselineLabel}</th>
            {reference && <th style={{ ...th, textAlign: 'right' }}>{comparison.referenceLabel}*</th>}
          </tr>
        </thead>
        <tbody>
          {METRICS.map(({ key, label, fmt, lowerIsBetter }) => {
            const diff = (model[key] - baseline[key]) * (lowerIsBetter ? -1 : 1);
            return (
              <tr key={key}>
                <td style={td}>{key === 'p1_hit' && comparison.first ? comparison.first : label}</td>
                <td style={{ ...td, ...num, color: diff > 0 ? '#34d058' : diff < 0 ? '#E10600' : '#dedede' }}>{fmt(model[key])}</td>
                <td style={{ ...td, ...num, color: '#dedede' }}>{fmt(baseline[key])}</td>
                {reference && <td style={{ ...td, ...num }}>{fmt(reference[key])}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function BacktestComparison() {
  const { data } = useApi('/api/backtest');
  if (!data) return null;
  const groups = [
    { key: 'held_out', title: 'Held-out seasons', note: 'Not used to choose the model settings, so this is the fair test.' },
    { key: 'tuning', title: 'Tuning seasons', note: 'Used to choose the model settings, so read these with more caution.' },
  ].filter(g => data[`${g.key}_races`] > 0);

  return (
    <div style={{ margin: '52px 0 36px' }}>
      <SectionHeader eyebrow="Backtest" title="Model vs Simple Methods" />
      <div style={{ fontSize: '12px', lineHeight: 1.7, color: '#888', marginBottom: '24px', maxWidth: '720px' }}>
        These are past races replayed in order, each predicted by a model trained only on earlier races. They were not published
        before those races. Green means the model beat the simple method, red means it lost. Lower is better for position error, higher for the rest.
        <br />* The official grid is for reference only. It includes penalties, which are not known when a live prediction is made. The colours compare with the qualifying order.
      </div>
      {groups.map(({ key, title, note }) => (
        <div key={key} style={{ marginBottom: '28px' }}>
          <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '3px', textTransform: 'uppercase', color: '#888', marginBottom: '6px' }}>
            {title}: {data[`${key}_years`].join(', ')} · {data[`${key}_races`]} races
          </div>
          <div style={{ fontSize: '11px', color: '#888', marginBottom: '14px' }}>
            {note}{data[`${key}_quali_races`] !== data[`${key}_races`] && ` The qualifying table covers ${data[`${key}_quali_races`]} races.`}
          </div>
          <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '12px' }}>
            {COMPARISONS.map(c => <ComparisonTable key={c.title} comparison={c} scores={data[key]} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Main ── */
export function ModelReport() {
  const { data: metrics, loading: metricsLoading } = useApi('/api/metrics');

  if (metricsLoading) {
    return (
      <div style={{ ...S.wrap, padding: '56px 48px' }}>
        {[1,2,3].map(i => (
          <div key={i} style={{ height: '80px', background: '#101010', borderRadius: '3px', marginBottom: '16px', animation: 'pulse 2s infinite' }} />
        ))}
      </div>
    );
  }

  const overall = metrics?.overall ?? {};
  const prequali = overall.prequali ?? {};
  const postquali = overall.postquali ?? {};
  const rounds = metrics?.rounds ?? [];
  const alpha = postquali.alpha ?? 0;

  const metricCards = [
    { val: `${((prequali.top3_hit ?? 0) * 100).toFixed(0)}%`, lbl: 'Top-3 Hit Rate', sub: `${rounds.length} rounds · before qualifying`, color: '#34d058' },
    { val: (prequali.ndcg ?? 0).toFixed(2), lbl: 'NDCG Score', sub: '1.0 = perfect ranking' },
    { val: (prequali.mae ?? 0).toFixed(1), lbl: 'MAE · Places', sub: 'Avg position error' },
    { val: `${(alpha * 100).toFixed(0)}%`, lbl: 'Qualifying Weight', sub: 'Post-quali model', color: '#F59E0B' },
  ];

  return (
    <div style={S.wrap}>
      <div style={{ padding: '56px 0 80px' }}>
        <SectionHeader
          eyebrow="ML System"
          title="Model Dashboard"
          meta={`${metrics?.label ?? ''}\nUpdated within the hour after each session`}
        />

        {/* 4 metric cards */}
        <div className="m-two" style={{
          display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '1px', background: 'rgba(255,255,255,.055)',
          border: '1px solid rgba(255,255,255,.055)', borderRadius: '3px',
          overflow: 'hidden', marginBottom: '20px',
        }}>
          {metricCards.map(m => (
            <div key={m.lbl} style={{ background: '#0c0c0c', padding: '28px 24px' }}>
              <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: '52px', color: m.color || '#fff', lineHeight: 1, letterSpacing: '-2px', marginBottom: '10px' }}>{m.val}</div>
              <div style={{ fontSize: '9px', letterSpacing: '2.5px', textTransform: 'uppercase', color: '#444' }}>{m.lbl}</div>
              <div style={{ fontSize: '11px', color: '#444', marginTop: '4px' }}>{m.sub}</div>
            </div>
          ))}
        </div>

        {/* Alpha split */}
        <AlphaPanel alpha={alpha} rounds={rounds} />

        {/* Accuracy timeline */}
        <AccuracyTimeline rounds={rounds} />

        {/* Backtest against simple methods */}
        <BacktestComparison />

        {/* Last season, as published */}
        <PublishedSeason />
      </div>
    </div>
  );
}
