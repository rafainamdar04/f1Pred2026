import { useState, useEffect, useRef, useCallback } from 'react';

// Every response is a static `<path>.json` file in public/api, written by `python -m f1 update`.
export function useApi(url) {
  const [result, setResult] = useState({ url: null, data: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const fetchData = useCallback(() => {
    if (!url) return;
    fetch(`${url}.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
        return res.json();
      })
      .then((json) => {
        if (mountedRef.current) {
          setResult({ url, data: json });
          setError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error(`Error fetching ${url}:`, err);
        if (mountedRef.current) {
          setError(err.message);
          setLoading(false);
        }
      });
  }, [url]);

  useEffect(() => {
    if (!url) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    fetchData();
  }, [url, fetchData]);

  return { data: result.url === url ? result.data : null, loading, error };
}
