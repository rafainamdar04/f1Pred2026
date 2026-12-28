// Race names are adjectives ("Australian Grand Prix"); the site shows the place.
const PLACES = {
  'Saudi Arabian': 'Saudi Arabia', Australian: 'Australia', Japanese: 'Japan', Chinese: 'China', Canadian: 'Canada', Portuguese: 'Portugal',
  British: 'Britain', Austrian: 'Austria', Belgian: 'Belgium', Hungarian: 'Hungary', Italian: 'Italy', Spanish: 'Spain', Turkish: 'Turkey',
  Dutch: 'Netherlands', 'United States': 'Austin', 'Sao Paulo': 'São Paulo',
};

export function getPlace(raceName) {
  const name = (raceName || '').replace(' Grand Prix', '');
  return PLACES[name] ?? name;
}
