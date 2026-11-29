import { useEffect, useState } from 'react';

/**
 * Where the participant app runs right now, as a phone would open it.
 *
 * In dev the Studio Vite server answers /__network with the participant port and this laptop's
 * Wi-Fi addresses (see vite.config.ts). Links and QR codes use a Wi-Fi address, so a phone on the
 * same network can open them; the Technician page picks which one. Falls back to localhost:5173.
 */

export interface LanAddress {
  name: string;
  address: string;
}

export interface NetworkInfo {
  participantPort: number;
  studioPort: number;
  addresses: LanAddress[];
}

/** '' = automatic (first Wi-Fi address), 'localhost' = this laptop only, or an IP address. */
const HOST_KEY = 'roomly.phoneHost';
const HOST_EVENT = 'roomly-phone-host';
const FALLBACK: NetworkInfo = { participantPort: 5173, studioPort: 5174, addresses: [] };

export function readHostChoice(): string {
  try {
    return localStorage.getItem(HOST_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveHostChoice(choice: string) {
  try {
    localStorage.setItem(HOST_KEY, choice);
  } catch {
    /* private mode: the choice lasts until reload */
  }
  window.dispatchEvent(new Event(HOST_EVENT));
}

/** The host links should use: the chosen one if it still exists, else the first Wi-Fi address. */
export function resolveHost(info: NetworkInfo, choice: string): string {
  if (choice === 'localhost') return 'localhost';
  if (choice && info.addresses.some((a) => a.address === choice)) return choice;
  return info.addresses[0]?.address ?? 'localhost';
}

export function useNetworkInfo(): { info: NetworkInfo; host: string; reload: () => void } {
  const [info, setInfo] = useState<NetworkInfo>(FALLBACK);
  const [choice, setChoice] = useState(readHostChoice);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch('/__network', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: NetworkInfo | null) => {
        if (!cancelled && data && Array.isArray(data.addresses)) setInfo(data);
      })
      .catch(() => {
        /* keep the fallback */
      });
    return () => {
      cancelled = true;
    };
  }, [version]);

  useEffect(() => {
    const onChange = () => setChoice(readHostChoice());
    window.addEventListener(HOST_EVENT, onChange);
    return () => window.removeEventListener(HOST_EVENT, onChange);
  }, []);

  return { info, host: resolveHost(info, choice), reload: () => setVersion((v) => v + 1) };
}

export function useParticipantOrigin(): string {
  const { info, host } = useNetworkInfo();
  return `http://${host}:${info.participantPort}`;
}
