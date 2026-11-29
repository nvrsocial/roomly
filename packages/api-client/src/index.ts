import { useEffect, useState } from 'react';
import type {
  Announcement,
  Attendee,
  ChatMessage,
  CopilotChangeSet,
  CopilotConversationMessage,
  CopilotResponse,
  EventPhase,
  EventRecord,
  EventSnapshot,
  FeedbackSubmission,
  ImportPreviewRow,
  Language,
  LiveStreamPayload,
  MealRedemption,
  MealScanResult,
  MealSlot,
  Session,
  SiteBlock,
  SiteTab,
  TechnicianSettings,
  UnansweredQuestion,
} from '@eventscape/types';
import { createInitialSnapshots, COMPANY_VENUES } from './seedData';
import { buildStarterSessions, buildTemplateBlocks } from './templates';

export { COMPANY_VENUES, createInitialSnapshots, buildStarterSessions, buildTemplateBlocks };

const STORAGE_KEY = 'eventscape_fallback_store_v1';

/** Meals of an event that has none saved yet. Keep in sync with DEFAULT_MEALS in services/dev-api. */
export const DEFAULT_MEALS: MealSlot[] = [
  { id: 'meal-breakfast', name: { en: 'Breakfast', sk: 'Raňajky', de: 'Frühstück' }, startTime: '08:00', endTime: '10:00' },
  { id: 'meal-lunch', name: { en: 'Lunch', sk: 'Obed', de: 'Mittagessen' }, startTime: '12:00', endTime: '13:30' },
];

export function mealsOf(snapshot: EventSnapshot): MealSlot[] {
  // An empty list is the admin's choice (no coupons); only missing data gets the defaults.
  return Array.isArray(snapshot.meals) ? snapshot.meals : DEFAULT_MEALS;
}

export function mealRedemptionsOf(snapshot: EventSnapshot): MealRedemption[] {
  return snapshot.mealRedemptions || [];
}

/** How many times this attendee may use this coupon (0 = it is not for them). Same rule as the dev-api. */
export function mealAllowance(meal: MealSlot, attendeeId: string): number {
  if (meal.audience === 'selected' && !(meal.attendeeIds || []).includes(attendeeId)) return 0;
  return Math.max(1, meal.perPerson ?? 1);
}

/** Text inside the participant's meal pass QR. The Studio scanner sends it to the API as it is. */
export function mealPassCode(eventId: string, personalToken: string): string {
  return `ROOMLY:${eventId}:${personalToken}`;
}

function loadFallback(): EventSnapshot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  const initial = createInitialSnapshots();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}

function saveFallback(data: EventSnapshot[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function addMinutesToTime(hhmm: string, deltaMin: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const total = Number(hStr) * 60 + Number(mStr) + deltaMin;
  const clamped = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => res.statusText);
    throw new Error(msg || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const eventscapeApi = {
  async listEvents(): Promise<EventSnapshot[]> {
    try {
      const data = await apiFetch<EventSnapshot[]>('/api/events');
      saveFallback(data);
      return data;
    } catch {
      return loadFallback();
    }
  },

  async getEvent(eventId: string): Promise<EventSnapshot> {
    try {
      return await apiFetch<EventSnapshot>(`/api/events/${eventId}`);
    } catch {
      const list = loadFallback();
      return list.find((e) => e.event.id === eventId) || list[0];
    }
  },

  async createEvent(payload: {
    title: string;
    subtitle?: string;
    audience: EventRecord['audience'];
    type: EventRecord['type'];
    expectedAttendees: number;
    date: string;
    endDate?: string;
    startTime?: string;
    endTime?: string;
    primaryColor?: string;
    logoText?: string;
    logoImageUrl?: string;
    coverImageUrl?: string;
    venueId: string;
    customVenue?: { name: string; address: string; city: string; roomNames: string[] };
    includeStarterAgenda?: boolean;
    languages: Language[];
  }): Promise<EventSnapshot> {
    try {
      return await apiFetch<EventSnapshot>('/api/events', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch {
      const list = loadFallback();
      const id = `evt-${Date.now()}`;
      const venue =
        payload.venueId === 'custom' && payload.customVenue
          ? {
              id: `venue-${id}`,
              name: payload.customVenue.name || 'Custom Venue',
              address: payload.customVenue.address || 'TBD',
              city: payload.customVenue.city || 'Košice',
              isCompanyVenue: false,
              wifiSsid: 'Event-Guest',
              rooms: (payload.customVenue.roomNames.length > 0
                ? payload.customVenue.roomNames
                : ['Main Room']
              ).map((name, idx) => ({
                id: `room-${id}-${idx + 1}`,
                venueId: `venue-${id}`,
                name,
                building: payload.customVenue?.name || 'Main',
                floor: 'Ground Floor',
                directions: {
                  en: `Follow signage to ${name}.`,
                  sk: `Sledujte značenie k miestnosti ${name}.`,
                  de: `Folgen Sie der Beschilderung zu ${name}.`,
                },
              })),
            }
          : COMPANY_VENUES.find((v) => v.id === payload.venueId) || COMPANY_VENUES[0];

      const subtitleText =
        payload.subtitle?.trim() ||
        `${payload.audience === 'internal' ? 'Internal Event' : 'External Event'} · ${venue.name}`;

      const snap: EventSnapshot = {
        event: {
          id,
          slug: `${payload.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${id.slice(-4)}`,
          title: { en: payload.title, sk: payload.title, de: payload.title },
          subtitle: { en: subtitleText, sk: subtitleText, de: subtitleText },
          audience: payload.audience,
          type: payload.type,
          expectedAttendees: payload.expectedAttendees,
          internationalGuests: payload.audience === 'external' ? 10 : 0,
          date: payload.date,
          endDate: payload.endDate,
          startTime: payload.startTime || '09:00',
          endTime: payload.endTime || '17:00',
          phase: 'before',
          published: false,
          readinessPct: payload.includeStarterAgenda ? 65 : 45,
          languages: payload.languages,
          accessCode: Math.random().toString(36).substring(2, 8).toUpperCase(),
          venueId: venue.id,
          theme: {
            mode: payload.audience === 'external' ? 'dark' : 'light',
            primaryColor: payload.primaryColor || '#e20074',
            accentGlow: payload.audience === 'external',
            logoText: payload.logoText || payload.title,
            logoImageUrl: payload.logoImageUrl,
            coverImageUrl: payload.coverImageUrl,
          },
          owners: ['Event Admin'],
        },
        venue,
        speakers: [],
        sessions: payload.includeStarterAgenda ? buildStarterSessions(id, venue) : [],
        announcements: [],
        blocks: buildTemplateBlocks({
          eventId: id,
          audience: payload.audience,
          type: payload.type,
          expectedAttendees: payload.expectedAttendees,
          venue,
        }),
        materials: [],
        attendees: [],
        questions: [],
        feedback: [],
        technician: {
          eventId: id,
          customDomain: '',
          aiProvider: 'anthropic',
          aiModel: 'claude-sonnet-4-20250514',
          dailyAiTokenLimit: 150000,
          webhookUrl: '',
          n8nSyncEnabled: false,
          dataRetentionDays: 90,
        },
        auditLog: [
          {
            id: `aud-${Date.now()}`,
            eventId: id,
            actor: 'Event Admin',
            role: 'admin',
            action: `Created ${payload.audience} event "${payload.title}"`,
            timestamp: new Date().toISOString(),
            undoable: false,
          },
        ],
      };
      list.push(snap);
      saveFallback(list);
      return snap;
    }
  },

  async duplicateEvent(eventId: string): Promise<EventSnapshot> {
    try {
      return await apiFetch<EventSnapshot>(`/api/events/${eventId}/duplicate`, { method: 'POST' });
    } catch {
      const list = loadFallback();
      const src = list.find((s) => s.event.id === eventId) || list[0];
      const newId = `evt-${Date.now()}`;
      const cloned: EventSnapshot = JSON.parse(JSON.stringify(src));
      cloned.event.id = newId;
      cloned.event.title = {
        en: `${src.event.title.en} (Copy)`,
        sk: `${src.event.title.sk} (Kópia)`,
        de: `${src.event.title.de} (Kopie)`,
      };
      cloned.event.phase = 'before';
      cloned.event.published = false;
      cloned.event.accessCode = Math.random().toString(36).substring(2, 8).toUpperCase();
      cloned.announcements = [];
      cloned.attendees = [];
      cloned.questions = [];
      cloned.feedback = [];
      list.push(cloned);
      saveFallback(list);
      return cloned;
    }
  },

  async upsertSpeaker(
    eventId: string,
    speaker: { id?: string; name: string; role: string; company: string; bio: EventRecord['subtitle'] }
  ): Promise<EventSnapshot> {
    try {
      return await apiFetch<EventSnapshot>(`/api/events/${eventId}/speakers`, {
        method: 'POST',
        body: JSON.stringify(speaker),
      });
    } catch {
      const list = loadFallback();
      const idx = list.findIndex((s) => s.event.id === eventId);
      if (idx >= 0) {
        const initials = speaker.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'SP';
        const item = { id: speaker.id || `spk-${Date.now()}`, ...speaker, avatarInitials: initials };
        list[idx] = { ...list[idx], speakers: [...list[idx].speakers, item] };
        saveFallback(list);
        return list[idx];
      }
      return list[0];
    }
  },

  async deleteSpeaker(eventId: string, speakerId: string): Promise<EventSnapshot> {
    try {
      return await apiFetch<EventSnapshot>(`/api/events/${eventId}/speakers/${speakerId}`, {
        method: 'DELETE',
      });
    } catch {
      const list = loadFallback();
      const idx = list.findIndex((s) => s.event.id === eventId);
      if (idx >= 0) {
        list[idx] = {
          ...list[idx],
          speakers: list[idx].speakers.filter((sp) => sp.id !== speakerId),
        };
        saveFallback(list);
        return list[idx];
      }
      return list[0];
    }
  },

  async upsertRoom(
    eventId: string,
    room: { id?: string; name: string; building: string; floor: string; capacity?: number; directions: EventRecord['subtitle'] }
  ): Promise<EventSnapshot> {
    try {
      return await apiFetch<EventSnapshot>(`/api/events/${eventId}/rooms`, {
        method: 'POST',
        body: JSON.stringify(room),
      });
    } catch {
      const list = loadFallback();
      const idx = list.findIndex((s) => s.event.id === eventId);
      if (idx >= 0) {
        const nextRoom = { id: room.id || `room-${Date.now()}`, venueId: list[idx].venue.id, ...room };
        const existingIdx = list[idx].venue.rooms.findIndex((r) => r.id === nextRoom.id);
        const rooms = [...list[idx].venue.rooms];
        if (existingIdx >= 0) rooms[existingIdx] = nextRoom;
        else rooms.push(nextRoom);
        list[idx] = { ...list[idx], venue: { ...list[idx].venue, rooms } };
        saveFallback(list);
        return list[idx];
      }
      return list[0];
    }
  },

  async deleteEvent(eventId: string): Promise<void> {
    try {
      await apiFetch(`/api/events/${eventId}`, { method: 'DELETE' });
    } catch {
      const list = loadFallback().filter((s) => s.event.id !== eventId);
      if (list.length > 0) saveFallback(list);
    }
  },

  async updateEventMeta(eventId: string, patch: Partial<EventRecord>): Promise<EventSnapshot> {
    try {
      return await apiFetch<EventSnapshot>(`/api/events/${eventId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    } catch {
      const list = loadFallback();
      const idx = list.findIndex((s) => s.event.id === eventId);
      if (idx >= 0) {
        list[idx] = { ...list[idx], event: { ...list[idx].event, ...patch } };
        saveFallback(list);
        return list[idx];
      }
      return list[0];
    }
  },

  async updateBlocks(eventId: string, blocks: SiteBlock[]): Promise<EventSnapshot> {
    try {
      return await apiFetch<EventSnapshot>(`/api/events/${eventId}/blocks`, {
        method: 'PUT',
        body: JSON.stringify({ blocks }),
      });
    } catch {
      const list = loadFallback();
      const idx = list.findIndex((s) => s.event.id === eventId);
      if (idx >= 0) {
        list[idx] = { ...list[idx], blocks };
        saveFallback(list);
        return list[idx];
      }
      return list[0];
    }
  },

  async delaySession(
    eventId: string,
    payload: {
      sessionId: string;
      deltaMin?: number;
      status?: Session['status'];
      roomId?: string;
      shiftFollowing?: boolean;
    }
  ): Promise<EventSnapshot> {
    try {
      return await apiFetch<EventSnapshot>(`/api/events/${eventId}/live/delay`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch {
      const list = loadFallback();
      const idx = list.findIndex((s) => s.event.id === eventId);
      if (idx >= 0) {
        const snap = { ...list[idx] };
        snap.sessions = snap.sessions.map((s) => {
          if (s.id !== payload.sessionId) return s;
          const d = payload.deltaMin ?? 0;
          return {
            ...s,
            originalStartTime: s.originalStartTime ?? s.startTime,
            originalEndTime: s.originalEndTime ?? s.endTime,
            startTime: d ? addMinutesToTime(s.startTime, d) : s.startTime,
            endTime: d ? addMinutesToTime(s.endTime, d) : s.endTime,
            delayMin: s.delayMin + d,
            status: payload.status ?? s.status,
            roomId: payload.roomId ?? s.roomId,
          };
        });
        list[idx] = snap;
        saveFallback(list);
        return snap;
      }
      return list[0];
    }
  },

  async undoLive(eventId: string): Promise<EventSnapshot> {
    return apiFetch<EventSnapshot>(`/api/events/${eventId}/live/undo`, { method: 'POST' });
  },

  async addAnnouncement(
    eventId: string,
    payload: {
      message: Announcement['message'];
      audience: Announcement['audience'];
      severity: Announcement['severity'];
      author: string;
    }
  ): Promise<EventSnapshot> {
    try {
      return await apiFetch<EventSnapshot>(`/api/events/${eventId}/announcements`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch {
      const list = loadFallback();
      const idx = list.findIndex((s) => s.event.id === eventId);
      if (idx >= 0) {
        const ann: Announcement = {
          id: `ann-${Date.now()}`,
          eventId,
          createdAt: new Date().toISOString(),
          ...payload,
        };
        list[idx] = { ...list[idx], announcements: [ann, ...list[idx].announcements] };
        saveFallback(list);
        return list[idx];
      }
      return list[0];
    }
  },

  async deleteAnnouncement(eventId: string, announcementId: string): Promise<EventSnapshot> {
    try {
      return await apiFetch<EventSnapshot>(`/api/events/${eventId}/announcements/${announcementId}`, {
        method: 'DELETE',
      });
    } catch {
      const list = loadFallback();
      const idx = list.findIndex((s) => s.event.id === eventId);
      if (idx >= 0) {
        list[idx] = {
          ...list[idx],
          announcements: list[idx].announcements.filter((a) => a.id !== announcementId),
        };
        saveFallback(list);
        return list[idx];
      }
      return list[0];
    }
  },

  async upsertSession(eventId: string, session: Partial<Session>): Promise<EventSnapshot> {
    try {
      return await apiFetch<EventSnapshot>(`/api/events/${eventId}/sessions`, {
        method: 'POST',
        body: JSON.stringify(session),
      });
    } catch {
      const list = loadFallback();
      const idx = list.findIndex((s) => s.event.id === eventId);
      if (idx >= 0) {
        const existingIdx = session.id
          ? list[idx].sessions.findIndex((s) => s.id === session.id)
          : -1;
        if (existingIdx >= 0) {
          const nextSessions = [...list[idx].sessions];
          nextSessions[existingIdx] = { ...nextSessions[existingIdx], ...session };
          list[idx] = { ...list[idx], sessions: nextSessions };
        } else {
          const created: Session = {
            id: session.id || `sess-${Date.now()}`,
            eventId,
            title: session.title || { en: 'New Session', sk: 'Nová sekcia', de: 'Neue Session' },
            description: session.description || { en: '', sk: '', de: '' },
            track: session.track || 'General',
            roomId: session.roomId || list[idx].venue.rooms[0]?.id || 'room-aurel',
            speakerIds: session.speakerIds || [],
            startTime: session.startTime || '14:00',
            endTime: session.endTime || '15:00',
            delayMin: 0,
            status: session.status || 'scheduled',
            teamsUrl: session.teamsUrl || '',
            materials: [],
          };
          list[idx] = { ...list[idx], sessions: [...list[idx].sessions, created] };
        }
        saveFallback(list);
        return list[idx];
      }
      return list[0];
    }
  },

  async deleteSession(eventId: string, sessionId: string): Promise<EventSnapshot> {
    try {
      return await apiFetch<EventSnapshot>(`/api/events/${eventId}/sessions/${sessionId}`, {
        method: 'DELETE',
      });
    } catch {
      const list = loadFallback();
      const idx = list.findIndex((s) => s.event.id === eventId);
      if (idx >= 0) {
        list[idx] = {
          ...list[idx],
          sessions: list[idx].sessions.filter((s) => s.id !== sessionId),
        };
        saveFallback(list);
        return list[idx];
      }
      return list[0];
    }
  },

  async importSessionsTable(eventId: string, rawText: string): Promise<EventSnapshot> {
    return apiFetch<EventSnapshot>(`/api/events/${eventId}/sessions/import`, {
      method: 'POST',
      body: JSON.stringify({ rawText }),
    });
  },

  async askChatbot(
    eventId: string,
    question: string,
    lang: Language
  ): Promise<ChatMessage> {
    return apiFetch<ChatMessage>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ eventId, question, lang }),
    });
  },

  async escalateQuestion(
    eventId: string,
    question: string,
    lang: Language
  ): Promise<UnansweredQuestion> {
    return apiFetch<UnansweredQuestion>(`/api/events/${eventId}/questions`, {
      method: 'POST',
      body: JSON.stringify({ question, lang }),
    });
  },

  async answerQuestion(
    eventId: string,
    questionId: string,
    payload: { answer: string; addToKnowledge: boolean; alsoAnnounce: boolean; dismiss?: boolean }
  ): Promise<EventSnapshot> {
    return apiFetch<EventSnapshot>(`/api/events/${eventId}/questions/${questionId}/answer`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async runCopilot(
    eventId: string,
    prompt: string,
    lang: Language,
    history: CopilotConversationMessage[] = []
  ): Promise<CopilotResponse> {
    return apiFetch<CopilotResponse>('/api/ai/copilot', {
      method: 'POST',
      body: JSON.stringify({ eventId, prompt, lang, history }),
    });
  },

  async applyCopilot(eventId: string, changeSet: CopilotChangeSet): Promise<EventSnapshot> {
    return apiFetch<EventSnapshot>('/api/ai/copilot/apply', {
      method: 'POST',
      body: JSON.stringify({ eventId, changeSet }),
    });
  },

  async previewAttendeeImport(
    eventId: string,
    csvText: string,
    fieldMap?: { nameIdx: number; emailIdx: number; langIdx: number; companyIdx: number; dietIdx: number }
  ): Promise<{ rows: ImportPreviewRow[] }> {
    return apiFetch(`/api/import/sources/${eventId}/preview`, {
      method: 'POST',
      body: JSON.stringify({ csvText, fieldMap }),
    });
  },

  async runAttendeeImport(
    eventId: string,
    rows: ImportPreviewRow[],
    source: Attendee['source']
  ): Promise<EventSnapshot> {
    return apiFetch(`/api/import/sources/${eventId}/run`, {
      method: 'POST',
      body: JSON.stringify({ rows, source }),
    });
  },

  async submitFeedback(
    eventId: string,
    rating: FeedbackSubmission['rating'],
    comment: string
  ): Promise<EventSnapshot> {
    return apiFetch(`/api/events/${eventId}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ rating, comment }),
    });
  },

  async updateTechnician(
    eventId: string,
    settings: Partial<TechnicianSettings>
  ): Promise<EventSnapshot> {
    return apiFetch(`/api/events/${eventId}/technician`, {
      method: 'PATCH',
      body: JSON.stringify(settings),
    });
  },

  /** Publishes a tab page made in Site Builder; participants see it at once (SSE blocks_updated). */
  async saveSitePage(eventId: string, tab: SiteTab, page: { html: string; css: string; fonts?: string[] }): Promise<EventSnapshot> {
    return apiFetch<EventSnapshot>(`/api/events/${eventId}/site-pages/${tab}`, {
      method: 'PUT',
      body: JSON.stringify(page),
    });
  },

  /** Removes a tab's Site Builder page: that tab goes back to the standard app screen. */
  async resetSitePage(eventId: string, tab: SiteTab): Promise<EventSnapshot> {
    return apiFetch<EventSnapshot>(`/api/events/${eventId}/site-pages/${tab}`, { method: 'DELETE' });
  },

  /** Technician → Event data: replaces one section of the event (e.g. "attendees") with raw JSON. */
  async saveDataSection(eventId: string, section: string, value: unknown): Promise<EventSnapshot> {
    return apiFetch<EventSnapshot>(`/api/events/${eventId}/data/${section}`, {
      method: 'PUT',
      body: JSON.stringify({ value }),
    });
  },

  async setPhase(eventId: string, phase: EventPhase): Promise<EventSnapshot> {
    return this.updateEventMeta(eventId, { phase });
  },

  async addMaterial(
    eventId: string,
    payload: {
      title: EventRecord['title'];
      description: EventRecord['subtitle'];
      kind: 'slides' | 'photo' | 'recording' | 'guide';
      sessionId?: string;
      url: string;
      locked: boolean;
    }
  ): Promise<EventSnapshot> {
    return apiFetch<EventSnapshot>(`/api/events/${eventId}/materials`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async toggleMaterialLock(
    eventId: string,
    materialId: string,
    locked: boolean
  ): Promise<EventSnapshot> {
    return apiFetch<EventSnapshot>(`/api/events/${eventId}/materials/${materialId}`, {
      method: 'PATCH',
      body: JSON.stringify({ locked }),
    });
  },

  async deleteMaterial(eventId: string, materialId: string): Promise<EventSnapshot> {
    return apiFetch<EventSnapshot>(`/api/events/${eventId}/materials/${materialId}`, {
      method: 'DELETE',
    });
  },

  /**
   * Food counter: give one meal to one attendee. Pass the scanned QR text (or a typed token / email)
   * as `code`, or an `attendeeId` picked from the list. Every outcome comes back with status 200.
   */
  async redeemMeal(
    eventId: string,
    payload: { mealId: string; code?: string; attendeeId?: string; by?: string }
  ): Promise<MealScanResult> {
    return apiFetch<MealScanResult>(`/api/events/${eventId}/meals/redeem`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /** Admin: replace the event's coupon list (names, times, how many per person, who gets them). */
  async updateMeals(eventId: string, meals: MealSlot[]): Promise<EventSnapshot> {
    return apiFetch<EventSnapshot>(`/api/events/${eventId}/meals`, {
      method: 'PUT',
      body: JSON.stringify({ meals }),
    });
  },

  /** Take back a meal given by mistake. */
  async undoMealRedemption(eventId: string, redemptionId: string): Promise<EventSnapshot> {
    return apiFetch<EventSnapshot>(`/api/events/${eventId}/meals/redemptions/${redemptionId}`, {
      method: 'DELETE',
    });
  },

  async unlockAllMaterials(eventId: string): Promise<EventSnapshot> {
    return apiFetch<EventSnapshot>(`/api/events/${eventId}/materials/unlock-all`, {
      method: 'POST',
    });
  },
};

export function useEventStream(
  eventId: string | undefined,
  onRefresh: () => void,
  onEvent?: (payload: LiveStreamPayload) => void
): { connected: boolean; lastPing: string | null } {
  const [connected, setConnected] = useState(false);
  const [lastPing, setLastPing] = useState<string | null>(null);

  useEffect(() => {
    if (!eventId) return;
    let closed = false;
    const source = new EventSource(`/api/events/${eventId}/stream`);

    source.onopen = () => {
      if (!closed) setConnected(true);
    };

    source.onmessage = (evt) => {
      if (closed) return;
      try {
        const parsed = JSON.parse(evt.data) as LiveStreamPayload;
        setLastPing(parsed.timestamp);
        if (parsed.type !== 'snapshot') {
          onEvent?.(parsed);
          onRefresh();
        }
      } catch {
        onRefresh();
      }
    };

    source.onerror = () => {
      if (!closed) setConnected(false);
    };

    return () => {
      closed = true;
      source.close();
    };
  }, [eventId, onRefresh, onEvent]);

  return { connected, lastPing };
}
