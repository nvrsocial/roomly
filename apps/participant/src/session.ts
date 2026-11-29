// Who is signed in on the participant site. In the live system this comes from Microsoft Entra ID
// (the account's email); here it is set by the demo account picker or by a personal link
// (?me=<personalToken>). The Coupons tab and the "coupon used" toast read it; nothing asks for an email.
import type { Attendee, EventSnapshot } from '@eventscape/types';

export interface ParticipantUser {
  email: string;
  name: string;
}

const USER_KEY = 'eventscape_participant_user_v1';

export function loadUser(): ParticipantUser | null {
  try {
    const saved = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    return saved && typeof saved.email === 'string' ? { email: saved.email, name: String(saved.name || saved.email) } : null;
  } catch {
    return null;
  }
}

export function saveUser(user: ParticipantUser | null) {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  } catch {
    // storage unavailable: the sign-in lasts until the page is reloaded
  }
}

/** The signed-in person's registration in this event (matched by email), if they are registered. */
export function findMe(snapshot: EventSnapshot | undefined, user: ParticipantUser | null): Attendee | undefined {
  if (!snapshot || !user) return undefined;
  const email = user.email.toLowerCase();
  return snapshot.attendees.find((a) => a.email.toLowerCase() === email);
}

/** Every registered person across the events, once per email (for the demo account picker). */
export function knownAccounts(events: EventSnapshot[]): Array<ParticipantUser & { eventIds: string[] }> {
  const byEmail = new Map<string, ParticipantUser & { eventIds: string[] }>();
  for (const snap of events) {
    for (const a of snap.attendees) {
      if (a.status === 'cancelled') continue;
      const key = a.email.toLowerCase();
      const entry = byEmail.get(key) ?? { email: a.email, name: a.name, eventIds: [] };
      entry.eventIds.push(snap.event.id);
      byEmail.set(key, entry);
    }
  }
  return [...byEmail.values()].sort((a, b) => a.name.localeCompare(b.name));
}
