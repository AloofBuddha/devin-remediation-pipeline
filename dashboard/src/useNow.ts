import { useEffect, useState } from 'react';

/**
 * A clock that ticks every second. Components read it so relative timestamps
 * ("synced 3s ago") advance smoothly instead of only on the data poll.
 */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
