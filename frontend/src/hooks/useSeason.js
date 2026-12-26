import { useSearchParams } from 'react-router-dom';

// Which season a page shows: the current one by default, or a past one via ?season=2026.
// Past seasons are served from public/api/<year>/ with the same file layout.
export function useSeason() {
  const [params, setParams] = useSearchParams();
  const season = params.get('season');

  const api = (path) => (season && path ? path.replace('/api/', `/api/${season}/`) : path);
  const link = (to) => (season ? `${to}?season=${season}` : to);
  const setSeason = (year) => {
    const next = new URLSearchParams(params);
    if (year) next.set('season', year);
    else next.delete('season');
    setParams(next, { replace: true });
  };

  return { season, isPast: Boolean(season), api, link, setSeason };
}
