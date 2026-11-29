import type { Language, Session, Venue } from '@eventscape/types';
import { pickLocalized } from '@eventscape/i18n';

function toIcsTimestamp(date: string, time: string): string {
  const cleanDate = date.replace(/-/g, '');
  const cleanTime = time.replace(':', '') + '00';
  return `${cleanDate}T${cleanTime}`;
}

export function buildIcsContent(
  eventTitle: string,
  eventDate: string,
  sessions: Session[],
  venue: Venue,
  lang: Language
): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Deutsche Telekom//EventScape//EN',
    'CALSCALE:GREGORIAN',
  ];

  for (const s of sessions) {
    if (s.status === 'cancelled') continue;
    const room = venue.rooms.find((r) => r.id === s.roomId);
    const location = room ? `${room.name} (${room.building}, ${room.floor})` : venue.name;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${s.id}@eventscape.telekom`,
      `DTSTART:${toIcsTimestamp(eventDate, s.startTime)}`,
      `DTEND:${toIcsTimestamp(eventDate, s.endTime)}`,
      `SUMMARY:${eventTitle} — ${pickLocalized(s.title, lang)}`,
      `LOCATION:${location}`,
      `DESCRIPTION:${pickLocalized(s.description, lang).replace(/\n/g, ' ')}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadIcsFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
