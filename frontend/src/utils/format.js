export const surname = (id) => (id || '').split('_').pop().toUpperCase();
export const pct = (v) => (v === 0 ? '0%' : v < 0.01 ? '<1%' : v > 0.99 && v < 1 ? '>99%' : `${Math.round(v * 100)}%`);
export const signed = (v, digits = 2) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(digits)}`;
export const gp = (name) => (name || '').replace('Grand Prix', 'GP');
export const fmtDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const fmtTime = (d) => `${new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`;

const HOUR = 3600000;
const over = (utc, hours = 0) => Date.now() > new Date(utc).getTime() + hours * HOUR;
const CHECKED = 'The site checks for official results every hour.';

// What to say in place of something that does not exist yet, or never will.
export function whenQualifyingPrediction(race) {
  if (over(race.freeze_utc)) return 'No qualifying prediction was made in time. None is added afterwards.';
  return `Made once the result of the race before is in, and frozen when ${race.is_sprint ? 'sprint qualifying' : 'qualifying'} starts on ${fmtTime(race.freeze_utc)}.`;
}
export function whenQualifyingResult(race) {
  return over(race.quali_start_utc, 1) ? `Qualifying is over. ${CHECKED}` : `Appears after qualifying, which starts on ${fmtTime(race.quali_start_utc)}.`;
}
export function whenPodiumPrediction(race) {
  if (race.finished || over(race.race_start_utc)) return 'No podium prediction was made before the start. None is added afterwards.';
  return race.qualified || over(race.quali_start_utc, 1)
    ? `Made as soon as the qualifying results are in, and frozen when the race starts on ${fmtTime(race.race_start_utc)}. ${CHECKED}`
    : `Appears after qualifying on ${fmtTime(race.quali_start_utc)}, and is frozen when the race starts.`;
}
export function whenPodiumResult(race) {
  return over(race.race_start_utc, 2) ? `The race is over. ${CHECKED}` : `Appears after the race, which starts on ${fmtTime(race.race_start_utc)}.`;
}

export const lastName = (name) => (name || '').split(' ').pop();
export const teamName = (name) => (name || '').replace(' Racing', '').replace(' F1 Team', '');
export const fmtDay = (d) => new Date(d).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
export const fmtClock = (d) => new Date(d).toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const years = (seasons) => `${seasons[0]}–${seasons.at(-1)}`;
export const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const word = (n) => WORDS[n] ?? String(n);
// "about two" when the average is close to a whole number, otherwise the number itself
export const about = (v) => (Math.abs(v - Math.round(v)) < 0.15 ? `about ${word(Math.round(v))}` : v.toFixed(1));

// 1 = the model is clearly better, -1 = clearly worse, 0 = the 95% range includes zero
const side = ({ low, high }) => (low > 0 ? 1 : high < 0 ? -1 : 0);
export function checkSides(check) {
  const { log_loss, drivers, exact } = check.difference;
  return { chances: 0 - side(log_loss), drivers: side(drivers), exact: side(exact) };
}
