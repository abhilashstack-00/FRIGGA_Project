import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { dayRange } from '../utils/time.js';

const REFRESH_MS = 30 * 1000;

// Loads the board for one day and keeps it up to date while the page is open.
export function useBoard(day) {
  const [board, setBoard] = useState(null);
  const [error, setError] = useState('');
  const [refreshCount, setRefreshCount] = useState(0);
  const refresh = useCallback(() => setRefreshCount((count) => count + 1), []);

  useEffect(() => {
    let isCurrent = true; // turns false when the day changes, so a late answer is ignored

    async function load() {
      const { from, to } = dayRange(day);
      try {
        const data = await api.board(from, to);
        if (!isCurrent) return;
        setBoard({ ...data, day, now: new Date(data.now) });
        setError('');
      } catch (requestError) {
        if (isCurrent) setError(requestError.message);
      }
    }
    const loadIfVisible = () => {
      if (!document.hidden) load();
    };

    load();
    const timer = setInterval(loadIfVisible, REFRESH_MS);
    document.addEventListener('visibilitychange', loadIfVisible);
    return () => {
      isCurrent = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', loadIfVisible);
    };
  }, [day, refreshCount]);

  return { board, error, refresh };
}
