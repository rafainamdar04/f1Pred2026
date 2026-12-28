import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { getPlace } from '../constants/places';
import { getTeamColor } from '../constants/teamColors';
import { LABEL, RED, T } from '../constants/styles';
import { capital, fmtDay, lastName, pct, surname, teamName, whenPodiumPrediction, whenPodiumResult, whenQualifyingPrediction, whenQualifyingResult } from '../utils/format';
import { DataTable, Named } from './data';

const SHOWN = 8;
const place = { label: 'Place', hideLabel: true, width: '40px', style: { color: '#b4b4b4' } };

function Qualifying({ race, data, people }) {
  const [all, setAll] = useState(false);
  const { rows = [], actual } = data ?? {};
  const order = actual?.rows ?? rows;
  const predicted = Object.fromEntries(rows.map((r, i) => [r.driver_id, i + 1]));
  const last = !actual ? 'Team' : rows.length ? 'Predicted' : null;
  return (
    <div style={{ flex: '1 1 380px', minWidth: 0 }}>
      <h4 style={{ ...T.sub, marginBottom: '16px' }}>Qualifying</h4>
      <DataTable
        cols={[place, { label: actual ? 'Qualified' : 'Predicted', header: true }, ...(last ? [{ label: last === 'Predicted' ? 'Predicted' : 'Team', right: true, width: '128px', style: { color: '#c9c9c9' } }] : [])]}
        rows={(all ? order : order.slice(0, 10)).map((r, i) => {
          const { name, team } = people(r);
          return { key: r.driver_id, cells: [i + 1, <Named color={getTeamColor(r.constructor_id)}>{name}</Named>, ...(last ? [actual ? predicted[r.driver_id] ?? '–' : team] : [])] };
        })} />
      {order.length > 10 && <button type="button" onClick={() => setAll(!all)} style={{ ...T.textButton, marginTop: '8px' }}>{all ? 'Top 10 only' : `All ${order.length} drivers`}</button>}
      {!actual && race.finished && <p style={T.small}>{whenQualifyingResult(race)}</p>}
    </div>
  );
}

// The pipeline decides who was closer: more podium drivers named, then more in the exact place.
function verdict({ closer, model, qualifying }) {
  const [a, b] = closer === 'qualifying' ? [qualifying, model] : [model, qualifying];
  const drivers = (n) => `${n} podium ${n === 1 ? 'driver' : 'drivers'}`;
  const chance = (s) => pct(Math.exp(-s.log_loss));
  const result = closer === 'level' ? `Level: both named ${drivers(a.drivers)}, ${a.exact} in the exact place.`
    : `${closer === 'model' ? 'The model' : 'Qualifying alone'} was closer, with ${a.drivers !== b.drivers ? `${drivers(a.drivers)} against ${b.drivers}` : `${a.exact} in the exact place against ${b.exact}`}.`;
  return `${result} The model gave the real result a ${chance(model)} chance, qualifying alone ${chance(qualifying)}.`;
}

function Podium({ race, data, people }) {
  const { rows = [], actual } = data ?? {};
  const names = Object.fromEntries([...(actual?.podium ?? []), ...rows].map((r) => [r.driver_id, people(r).name]));
  const real = actual?.podium.map((r) => r.driver_id);
  const pick = (id, i) => (
    <>{names[id]}{real && <span style={{ display: 'block', color: '#b4b4b4' }}>{real[i] === id ? 'Exact place' : real.includes(id) ? 'On the podium' : 'Missed'}</span>}</>
  );
  const chance = (label) => ({ label, right: true, width: '56px' });
  return (
    <div style={{ flex: '1.25 1 420px', minWidth: 0 }}>
      <h4 style={{ ...T.sub, marginBottom: '16px' }}>Podium</h4>
      {(real || rows.length > 0) && (
        <DataTable
          cols={[place, ...(real ? [{ label: 'Finished', header: true, style: { fontWeight: 600 } }] : []), ...(rows.length ? [{ label: 'Model' }, { label: 'Qualified' }] : [])]}
          rows={['1st', '2nd', '3rd'].map((p, i) => ({ key: p, cells: [p, ...(real ? [names[real[i]]] : []), ...(rows.length ? [pick(data.model_podium[i], i), pick(data.baseline_podium[i], i)] : [])] }))} />
      )}
      {real && rows.length > 0 && <p style={{ ...T.small, margin: '16px 0 32px', color: '#fff' }}>{verdict(actual)}</p>}
      {!real && rows.length > 0 && <p style={{ ...T.small, margin: '16px 0 32px' }}>{whenPodiumResult(race)}</p>}
      {!rows.length && (
        <p style={{ ...T.small, marginTop: real ? '16px' : 0 }}>
          {!race.qualified && !race.finished && Date.now() < new Date(race.quali_start_utc) ? `Predicted after qualifying on ${fmtDay(race.quali_start_utc)}.` : whenPodiumPrediction(race)}
        </p>
      )}
      {rows.length > 0 && (
        <DataTable cols={[{ label: 'Model’s chances', header: true }, chance('1st'), chance('2nd'), chance('3rd')]}
          rows={rows.slice(0, 5).map((r) => ({ key: r.driver_id, cells: [<Named color={getTeamColor(r.constructor_id)}>{names[r.driver_id]}</Named>, pct(r.first), pct(r.second), pct(r.third)] }))} />
      )}
    </div>
  );
}

function note(race, previous, isNext, qualifying) {
  if (!race.qualifying_predicted && !race.qualified) {
    return isNext || !previous || race.finished ? whenQualifyingPrediction(race) : `${fmtDay(race.race_start_utc)}. Predicted after ${getPlace(previous.name)}.`;
  }
  if (!race.qualified) {
    return Date.now() < new Date(race.freeze_utc) ? `Locks when ${race.is_sprint ? 'sprint qualifying' : 'qualifying'} starts.` : `Prediction locked. ${whenQualifyingResult(race)}`;
  }
  if (!race.qualifying_predicted) return whenQualifyingPrediction(race);
  const off = qualifying?.actual?.mae?.toFixed(1);
  return off ? `Qualifying prediction: ${off === '1.0' ? 'one place' : `${off} places`} off on average.` : '';
}

function RaceResults({ race, previous, isNext, people }) {
  const url = `/api/predictions/${race.round}`;
  const hasQualifying = race.qualifying_predicted || race.qualified;
  const hasPodium = race.podium_predicted || race.finished;
  const { data: qualifying, error: noQualifying } = useApi(hasQualifying ? `${url}/qualifying` : null);
  const { data: podium, error: noPodium } = useApi(hasPodium ? `${url}/podium` : null);
  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <h3 style={T.m}>{getPlace(race.name)}</h3>
        <p style={T.small}>{note(race, previous, isNext, qualifying)}</p>
      </div>
      {(noQualifying || noPodium) && <p style={T.small}>Some of this race’s data could not be loaded. Try again later.</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '48px 64px', alignItems: 'flex-start' }}>
        {qualifying && <Qualifying race={race} data={qualifying} people={people} />}
        {(podium || (hasQualifying && !hasPodium)) && <Podium race={race} data={podium} people={people} />}
      </div>
    </>
  );
}

export function RacePicker({ calendar, standings, round }) {
  const navigate = useNavigate();
  const { races, next_round } = calendar;
  const next = races.find((r) => r.round === next_round);
  const opening = (next?.qualified ? next : races.findLast((r) => r.finished)) ?? next ?? races[0];
  const race = races.find((r) => r.round === round) ?? opening;
  const [every, setEvery] = useState(false);
  const [anchor, setAnchor] = useState(race.round); // the short list stays put while races in it are picked
  const at = races.findIndex((r) => r.round === anchor);
  const start = Math.max(0, Math.min(at - SHOWN / 2, races.length - SHOWN));
  const list = every ? races : races.slice(start, start + SHOWN);

  const entries = Object.fromEntries((standings?.drivers ?? []).map((d) => [d.driver_id, d]));
  const people = ({ driver_id, constructor_id }) => ({
    name: lastName(entries[driver_id]?.driver_name) || capital(surname(driver_id).toLowerCase()),
    team: teamName(standings?.constructors.find((t) => t.constructor_id === constructor_id)?.constructor_name) || constructor_id.split('_').map(capital).join(' '),
  });

  return (
    <section id="races" style={{ ...T.wrap, display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <h2 style={T.l}>Races</h2>
      <div role="group" aria-label="Choose a race" style={{ display: 'flex', flexWrap: 'wrap', gap: '0 24px' }}>
        {list.map((r) => {
          const on = r === race;
          return (
            <button key={r.round} type="button" aria-pressed={on} onClick={() => navigate(`/race/${r.round}`, { replace: true, state: { stay: true } })}
              style={{
                fontFamily: LABEL, background: 'none', border: 0, padding: 0, minHeight: '44px', fontSize: '16px', cursor: 'pointer',
                color: on ? '#fff' : r.finished || r === next ? '#dedede' : '#a6a6a6', fontWeight: on ? 600 : 400,
                textDecoration: on ? `underline 3px ${RED}` : 'none', textUnderlineOffset: '.5em',
              }}>{getPlace(r.name)}</button>
          );
        })}
        {races.length > SHOWN && <button type="button" onClick={() => { setAnchor(race.round); setEvery(!every); }} style={T.textButton}>{every ? 'Fewer races' : `All ${races.length} races`}</button>}
      </div>
      <RaceResults key={race.round} race={race} previous={races[races.indexOf(race) - 1]} isNext={race === next} people={people} />
    </section>
  );
}
