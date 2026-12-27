import { Link } from 'react-router-dom';
import { useApi } from '../hooks/useApi';

const S = {
  wrap: { maxWidth: '1180px', margin: '0 auto', padding: '0 48px' },
  card: { background: '#0c0c0c', border: '1px solid rgba(255,255,255,.055)', borderRadius: '3px' },
  heading: { fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '20px', color: '#fff', marginBottom: '10px' },
  text: { fontSize: '13px', lineHeight: 1.75, color: '#888' },
};

function Section({ title, children }) {
  return (
    <section style={{ ...S.card, padding: '24px 28px', marginBottom: '12px' }}>
      <h2 style={S.heading}>{title}</h2>
      <div style={{ ...S.text, display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '760px' }}>{children}</div>
    </section>
  );
}

function List({ items }) {
  return (
    <ul style={{ display: 'flex', flexDirection: 'column', gap: '8px', listStyle: 'none' }}>
      {items.map(([name, text]) => (
        <li key={name} style={{ paddingLeft: '12px', borderLeft: '2px solid rgba(225,6,0,.4)' }}>
          <b style={{ color: '#dedede', fontWeight: 600 }}>{name}:</b> {text}
        </li>
      ))}
    </ul>
  );
}

const STAGES = [
  { when: 'Before the weekend', title: '1. Qualifying', text: 'A ranking model predicts the qualifying order from past results.' },
  { when: 'After qualifying', title: '2. Podium', text: 'A second model gives every driver a chance of finishing 1st, 2nd and 3rd.' },
  { when: 'After the race', title: '3. Update', text: 'The result is added, the models are trained again, and the title chances are worked out again.' },
];

export function Method() {
  const { data: check } = useApi('/api/podium-check');
  const { data: forecast } = useApi('/api/title-forecast');
  const chosen = check?.settings_chosen_on;
  const tuning = chosen?.length ? `${chosen[0]} to ${chosen.at(-1)}` : 'earlier seasons';

  return (
    <div style={S.wrap}>
      <div style={{ padding: '56px 0 80px' }}>
        <div style={{ marginBottom: '28px' }}>
          <div style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '3px', textTransform: 'uppercase', color: '#444', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ width: '14px', height: '1px', background: '#E10600', display: 'inline-block' }} />
            How it works
          </div>
          <h1 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 'clamp(24px, 2.5vw, 36px)', color: '#fff', letterSpacing: '-.5px', lineHeight: 1 }}>Method</h1>
        </div>

        <Section title="Data">
          <p>
            Race, sprint and qualifying results come from the Jolpica F1 API, from the 2021 season onwards.
            Each past season is checked against the official driver and constructor standings before it is accepted.
          </p>
        </Section>

        <Section title="Each race weekend">
          <div className="m-stack" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '12px' }}>
            {STAGES.map(s => (
              <div key={s.title} style={{ background: '#101010', border: '1px solid rgba(255,255,255,.055)', borderRadius: '2px', padding: '16px' }}>
                <div style={{ fontSize: '9px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#888', marginBottom: '6px' }}>{s.when}</div>
                <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: '16px', color: '#fff', marginBottom: '6px' }}>{s.title}</div>
                <div style={{ fontSize: '12px', lineHeight: 1.6 }}>{s.text}</div>
              </div>
            ))}
          </div>
          <p>
            Before each race, everything is trained again with all races so far. The inputs and settings stay the same all season, so only the data grows.
          </p>
        </Section>

        <Section title="The podium model">
          <List items={[
            ['Qualifying position', 'the official order, before grid penalties.'],
            ['Gap to pole', 'in seconds, from each driver’s last timed qualifying lap.'],
            ['Driver form', 'average points over the last 20 races, with recent races weighted most. Points use today’s scoring table for every season.'],
            ['Team form', 'the same average for the team’s cars.'],
            ['Qualifying surprise', 'how far the driver beat or missed the qualifying position predicted before the weekend.'],
          ]} />
          <p>
            Each input has one weight, and together they give a driver a strength. The stronger a driver, the likelier the win. Second place is then
            shared out the same way among the drivers left, and then third. This is called a Plackett-Luce model. The weights are fitted on the top three of
            every earlier race, with a small penalty that keeps them moderate.
          </p>
          <p>
            A new driver or team has no form yet, so the typical value from earlier races is used.
          </p>
          <p>
            It is compared with the same model using qualifying position only. If the full model does no better than that, the other inputs add nothing.
          </p>
        </Section>

        <Section title="The qualifying model">
          <p>
            The qualifying order comes from small decision trees (XGBoost) that look at recent qualifying results, recent points, the driver’s record at the track and
            experience. The reasons shown when you hover over a driver are the three inputs that moved that driver most compared with the rest of the field.
          </p>
        </Section>

        <Section title="Qualifying order, not the official grid">
          <p>
            Penalties can move a driver down the official starting grid after qualifying. When the race prediction is made, only the
            qualifying order is known. So both podium models are trained, checked and used live on the qualifying order. The official grid is used only for the few drivers who have no qualifying position.
          </p>
        </Section>

        <Section title="Keeping future results out">
          <p>
            A model that has seen the answer looks better than it is. Inputs for a race are built only from earlier races, and each model is
            trained only on earlier races. The expected qualifying positions used in training are made the same way.
          </p>
          <p>
            An automated test changes a race and everything after it, then checks that the inputs for that race stay the same.
          </p>
          <p>
            The <Link to="/model" style={{ color: '#dedede' }}>Model page</Link> shows how the podium model would have done on past races, as averages only.
            Those were not published before the races. The settings were compared on {tuning}, and all past seasons have been explored, so the 2027 season is the only untouched test.
          </p>
        </Section>

        <Section title="When predictions are frozen">
          <List items={[
            ['Qualifying prediction', 'frozen when qualifying starts, or when sprint qualifying starts on a sprint weekend.'],
            ['Podium prediction', 'made once qualifying results are in, and frozen when the race starts. The podium from qualifying position only is saved with it.'],
            ['Title chances', 'saved after every race and never changed afterwards. The pre-season forecast can change until the first weekend starts.'],
          ]} />
          <p>Live scores use only these saved predictions. If one was not made in time, the race is shown without it and nothing is filled in later.</p>
        </Section>

        <Section title="Title forecast">
          <p>
            The rest of the season is simulated {forecast ? forecast.simulations.toLocaleString('en-GB') : 'thousands of'} times, starting from the current points.
            Each remaining race and sprint gets a random finishing order in which stronger drivers are more likely to be ahead.
            Strength comes from a separate decision-tree model of recent form that ignores the circuit and qualifying{forecast?.model_versions ? `, averaged over ${forecast.model_versions} random versions so that one lucky or unlucky fit does not decide the favourite` : ''}.
          </p>
          <p>
            Every simulated season also gives each team and driver a random shift in form, because the order today may not last.
            The title chance is the share of simulated seasons a driver or team wins.
            {forecast?.close_margin ? ` When the top two are within ${Math.round(forecast.close_margin * 100)} percentage points, the forecast is marked too close to call.` : ''}
          </p>
        </Section>

        <Section title="Known limits">
          <List items={[
            ['Grid penalties', 'penalties are not known to the model, so a driver who qualifies well but starts further back will be predicted too high.'],
            ['Missing inputs', 'weather, tyres, practice sessions and car reliability are not used.'],
            ['Late data', 'if qualifying results arrive after the race starts, there is no podium prediction.'],
            ['Few races', 'a season has about two dozen races, so small differences between the two podiums can be luck.'],
            ['Title forecast', `it assumes the listed calendar and drivers, and was tuned on only three seasons, so its percentages are rough.`],
          ]} />
        </Section>
      </div>
    </div>
  );
}
