import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

// Scrolls to the section a link points at once the data is on the page, or to the top of a newly opened page.
export function useArrival(ready, section) {
  const { hash, key, state } = useLocation();
  const type = useNavigationType();
  const target = section ?? hash.slice(1);
  useEffect(() => {
    if (!ready || state?.stay) return;
    if (target) document.getElementById(target)?.scrollIntoView();
    else if (type !== 'POP') window.scrollTo(0, 0); // on back and reload the browser restores the position
  }, [ready, key, state, target, type]);
}
