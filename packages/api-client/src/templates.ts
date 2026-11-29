import type {
  EventAudience,
  EventType,
  Session,
  SiteBlock,
  Venue,
} from '@eventscape/types';

export function buildTemplateBlocks(opts: {
  eventId: string;
  audience: EventAudience;
  type: EventType;
  expectedAttendees: number;
  venue: Venue;
}): SiteBlock[] {
  const { eventId, audience, type, expectedAttendees, venue } = opts;
  const uid = () => `${eventId}-${Math.random().toString(36).slice(2, 7)}`;

  const blocks: SiteBlock[] = [
    {
      id: `blk-hero-${uid()}`,
      eventId,
      kind: 'hero',
      position: 0,
      enabled: true,
      visibleIn: ['before', 'during', 'after'],
      audience: 'all',
      title: { en: 'Hero', sk: 'Úvod', de: 'Hero' },
      config: { showCountdown: true },
      content: {
        en: {
          badge:
            audience === 'internal'
              ? 'DEUTSCHE TELEKOM · INTERNAL EVENT'
              : 'DEUTSCHE TELEKOM · EXTERNAL EVENT',
          highlight: `${expectedAttendees} Attendees · ${venue.city}`,
        },
        sk: {
          badge:
            audience === 'internal'
              ? 'DEUTSCHE TELEKOM · INTERNÉ PODUJATIE'
              : 'DEUTSCHE TELEKOM · EXTERNÉ PODUJATIE',
          highlight: `${expectedAttendees} účastníkov · ${venue.city}`,
        },
        de: {
          badge:
            audience === 'internal'
              ? 'DEUTSCHE TELEKOM · INTERNES EVENT'
              : 'DEUTSCHE TELEKOM · EXTERNES EVENT',
          highlight: `${expectedAttendees} Teilnehmende · ${venue.city}`,
        },
      },
    },
    {
      id: `blk-ann-${uid()}`,
      eventId,
      kind: 'announcements',
      position: 1,
      enabled: true,
      visibleIn: ['before', 'during', 'after'],
      audience: 'all',
      title: { en: 'Live Announcements', sk: 'Živé oznamy', de: 'Live-Mitteilungen' },
      config: {},
      content: { en: {}, sk: {}, de: {} },
    },
    {
      id: `blk-now-${uid()}`,
      eventId,
      kind: 'now_next',
      position: 2,
      enabled: true,
      visibleIn: ['before', 'during'],
      audience: 'all',
      title: { en: 'Now & Next', sk: 'Teraz a nasleduje', de: 'Jetzt & Danach' },
      config: { maxNext: 3, showRooms: true },
      content: { en: {}, sk: {}, de: {} },
    },
    {
      id: `blk-rooms-${uid()}`,
      eventId,
      kind: 'rooms_directions',
      position: 3,
      enabled: true,
      visibleIn: ['before', 'during'],
      audience: 'all',
      title: { en: 'Rooms & Directions', sk: 'Miestnosti a navigácia', de: 'Räume & Wegbeschreibung' },
      config: {},
      content: { en: {}, sk: {}, de: {} },
    },
    {
      id: `blk-practical-${uid()}`,
      eventId,
      kind: 'practical_info',
      position: 4,
      enabled: true,
      visibleIn: ['before', 'during'],
      audience: 'all',
      title: { en: 'Practical Info', sk: 'Praktické info', de: 'Praktische Infos' },
      config: {},
      content: {
        en: {
          wifi: venue.wifiNote?.en || venue.wifiSsid || 'Ask host desk for Wi-Fi details.',
          parking: venue.parkingNote?.en || `Venue: ${venue.address}`,
          checkIn: `Registration open at ${venue.name}.`,
        },
        sk: {
          wifi: venue.wifiNote?.sk || venue.wifiSsid || 'Informácie o Wi-Fi u organizátora.',
          parking: venue.parkingNote?.sk || `Miesto: ${venue.address}`,
          checkIn: `Registrácia na mieste: ${venue.name}.`,
        },
        de: {
          wifi: venue.wifiNote?.de || venue.wifiSsid || 'WLAN-Daten am Empfang.',
          parking: venue.parkingNote?.de || `Ort: ${venue.address}`,
          checkIn: `Check-in vor Ort: ${venue.name}.`,
        },
      },
    },
  ];

  if (type === 'hackathon') {
    blocks.push({
      id: `blk-judging-${uid()}`,
      eventId,
      kind: 'teams_judging',
      position: blocks.length,
      enabled: true,
      visibleIn: ['before', 'during', 'after'],
      audience: 'all',
      title: { en: 'Teams & Judging', sk: 'Tímy a hodnotenie', de: 'Teams & Bewertung' },
      config: {},
      content: { en: {}, sk: {}, de: {} },
    });
  }

  if (audience === 'external') {
    blocks.push(
      {
        id: `blk-travel-${uid()}`,
        eventId,
        kind: 'travel_international',
        position: blocks.length,
        enabled: true,
        visibleIn: ['before', 'during'],
        audience: 'all',
        title: { en: 'Travel & Hotels', sk: 'Cestovanie a hotely', de: 'Anreise & Hotels' },
        config: {},
        content: {
          en: {
            airport: `Venue address: ${venue.address}, ${venue.city}.`,
            hotel: 'Add partner hotel or shuttle information in Site Builder.',
          },
          sk: {
            airport: `Adresa podujatia: ${venue.address}, ${venue.city}.`,
            hotel: 'Doplňte odporúčaný hotel alebo dopravu v Editore stránky.',
          },
          de: {
            airport: `Veranstaltungsort: ${venue.address}, ${venue.city}.`,
            hotel: 'Partnerhotel oder Shuttle-Hinweise im Site-Builder ergänzen.',
          },
        },
      },
      {
        id: `blk-faq-${uid()}`,
        eventId,
        kind: 'faq',
        position: blocks.length + 1,
        enabled: true,
        visibleIn: ['before', 'during', 'after'],
        audience: 'all',
        title: { en: 'FAQ', sk: 'Časté otázky', de: 'Häufige Fragen' },
        config: {},
        content: {
          en: {
            items: [
              { q: 'Do I need to download an app?', a: 'No, everything works right in your browser.' },
            ],
          },
          sk: {
            items: [
              { q: 'Musím si sťahovať aplikáciu?', a: 'Nie, všetko funguje priamo v prehliadači.' },
            ],
          },
          de: {
            items: [
              { q: 'Muss ich eine App herunterladen?', a: 'Nein, alles läuft direkt im Browser.' },
            ],
          },
        },
      }
    );
  }

  blocks.push(
    {
      id: `blk-contacts-${uid()}`,
      eventId,
      kind: 'contacts',
      position: blocks.length,
      enabled: true,
      visibleIn: ['before', 'during', 'after'],
      audience: 'all',
      title: { en: 'Organizer Contacts', sk: 'Kontakty na organizátorov', de: 'Ansprechpartner' },
      config: {},
      content: {
        en: { desk: `Organizer desk · ${venue.name} · events@telekom.sk` },
        sk: { desk: `Infopult organizátora · ${venue.name} · events@telekom.sk` },
        de: { desk: `Organisations-Desk · ${venue.name} · events@telekom.sk` },
      },
    },
    {
      id: `blk-feedback-${uid()}`,
      eventId,
      kind: 'feedback',
      position: blocks.length + 1,
      enabled: true,
      visibleIn: ['during', 'after'],
      audience: 'attendees_only',
      title: { en: 'Instant Feedback', sk: 'Rýchla spätná väzba', de: 'Direktes Feedback' },
      config: {},
      content: { en: {}, sk: {}, de: {} },
    }
  );

  return blocks.map((b, index) => ({ ...b, position: index }));
}

export function buildStarterSessions(eventId: string, venue: Venue): Session[] {
  const mainRoomId = venue.rooms[0]?.id || 'room-main';
  return [
    {
      id: `sess-${eventId}-1`,
      eventId,
      title: {
        en: 'Welcome & Opening',
        sk: 'Privítanie a otvorenie',
        de: 'Begrüßung & Eröffnung',
      },
      description: {
        en: 'Introduction, goals of the day, and key logistics.',
        sk: 'Úvodné slovo, ciele dňa a organizačné pokyny.',
        de: 'Einführung, Tagesziele und organisatorische Hinweise.',
      },
      track: 'Main',
      roomId: mainRoomId,
      speakerIds: [],
      startTime: '09:00',
      endTime: '10:00',
      delayMin: 0,
      status: 'scheduled',
      materials: [],
    },
    {
      id: `sess-${eventId}-2`,
      eventId,
      title: {
        en: 'Main Workshop / Working Session',
        sk: 'Hlavný workshop / pracovný blok',
        de: 'Hauptworkshop / Arbeitssession',
      },
      description: {
        en: 'Collaborative session. Edit title and room in Agenda Editor.',
        sk: 'Spoločná pracovná časť. Názov a miestnosť upravíte v Editore programu.',
        de: 'Kollaborative Session. Titel und Raum im Agenda-Editor anpassen.',
      },
      track: 'Workshop',
      roomId: mainRoomId,
      speakerIds: [],
      startTime: '10:15',
      endTime: '12:00',
      delayMin: 0,
      status: 'scheduled',
      materials: [],
    },
  ];
}
