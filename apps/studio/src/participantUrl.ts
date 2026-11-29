import { useEffect, useState } from 'react';

const FALLBACK = 'http://localhost:5173';

/**
 * Where the participant app runs right now. In dev the Studio Vite server answers
 * /__participant-url with the port the participant server really got (see vite.config.ts),
 * so links keep working when that port changes. Falls back to :5173.
 */
export function useParticipantOrigin(): string {
  const [origin, setOrigin] = useState(FALLBACK);
  useEffect(() => {
    let cancelled = false;
    fetch('/__participant-url', { cache: 'no-store' })
      .then((res) => (res.ok ? res.text() : ''))
      .then((text) => {
        const url = text.trim();
        if (!cancelled && /^https?:\/\//.test(url)) setOrigin(url.replace(/\/$/, ''));
      })
      .catch(() => {
        /* keep the fallback */
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return origin;
}
