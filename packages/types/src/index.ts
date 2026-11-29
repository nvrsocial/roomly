export type Language = 'sk' | 'en' | 'de';

export type LocalizedText = Record<Language, string>;

export type Role = 'participant' | 'admin' | 'technician';

export type EventAudience = 'internal' | 'external';

export type EventType =
  | 'team_day'
  | 'training'
  | 'workshop'
  | 'hackathon'
  | 'conference'
  | 'other';

export type EventPhase = 'before' | 'during' | 'after';

export type ThemeMode = 'dark' | 'light';

export type BlockKind =
  | 'hero'
  | 'announcements'
  | 'now_next'
  | 'agenda'
  | 'speakers'
  | 'practical_info'
  | 'rooms_directions'
  | 'food'
  | 'travel_international'
  | 'faq'
  | 'contacts'
  | 'materials'
  | 'ai_chat'
  | 'teams_judging'
  | 'sponsors'
  | 'feedback'
  | 'custom';

export type BlockAudience = 'all' | 'attendees_only';

export type SessionStatus = 'scheduled' | 'live' | 'done' | 'cancelled';

export interface EventTheme {
  mode: ThemeMode;
  primaryColor: string;
  accentGlow: boolean;
  logoText?: string;
  logoImageUrl?: string;
  coverImageUrl?: string;
  customCss?: string;
}

export interface Room {
  id: string;
  venueId: string;
  name: string;
  building: string;
  floor: string;
  capacity?: number;
  directions: LocalizedText;
}

export interface Venue {
  id: string;
  name: string;
  address: string;
  city: string;
  isCompanyVenue: boolean;
  wifiSsid?: string;
  wifiNote?: LocalizedText;
  parkingNote?: LocalizedText;
  rooms: Room[];
}

export interface Speaker {
  id: string;
  name: string;
  role: string;
  company: string;
  avatarInitials: string;
  bio: LocalizedText;
}

export interface SessionMaterial {
  id: string;
  title: LocalizedText;
  kind: 'slides' | 'photo' | 'recording' | 'document';
  url: string;
  lockedUntilDone: boolean;
}

export interface Session {
  id: string;
  eventId: string;
  title: LocalizedText;
  description: LocalizedText;
  track: string;
  roomId: string;
  speakerIds: string[];
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  originalStartTime?: string;
  originalEndTime?: string;
  delayMin: number;
  status: SessionStatus;
  teamsUrl?: string;
  materials: SessionMaterial[];
}

export interface Announcement {
  id: string;
  eventId: string;
  message: LocalizedText;
  audience: BlockAudience;
  severity: 'info' | 'warning' | 'urgent';
  createdAt: string;
  author: string;
}

export interface SiteBlock {
  id: string;
  eventId: string;
  kind: BlockKind;
  position: number;
  enabled: boolean;
  visibleIn: EventPhase[];
  audience: BlockAudience;
  title: LocalizedText;
  config: Record<string, unknown>;
  content: Record<Language, Record<string, unknown>>;
}

export interface EventRecord {
  id: string;
  slug: string;
  title: LocalizedText;
  subtitle: LocalizedText;
  audience: EventAudience;
  type: EventType;
  expectedAttendees: number;
  internationalGuests: number;
  date: string; // YYYY-MM-DD
  endDate?: string;
  startTime: string;
  endTime: string;
  phase: EventPhase;
  published: boolean;
  readinessPct: number;
  languages: Language[];
  accessCode: string;
  venueId: string;
  theme: EventTheme;
  owners: string[];
}

export interface Attendee {
  id: string;
  eventId: string;
  name: string;
  email: string;
  language: Language;
  company: string;
  diet?: string;
  status: 'invited' | 'active' | 'cancelled';
  source: 'api' | 'csv' | 'outlook';
  personalToken: string;
  starredSessionIds: string[];
}

/**
 * A coupon the organizers set up, e.g. breakfast, lunch or 2 coffees.
 * Each person it is for can use it `perPerson` times (1 when missing, in older data).
 */
export interface MealSlot {
  id: string;
  name: LocalizedText;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  perPerson?: number;
  /** 'all' (default) = every attendee; 'selected' = only `attendeeIds`. */
  audience?: 'all' | 'selected';
  attendeeIds?: string[];
}

/** One attendee collected one meal. Written when the organizer scans the attendee's meal pass QR. */
export interface MealRedemption {
  id: string;
  eventId: string;
  attendeeId: string;
  mealId: string;
  redeemedAt: string; // ISO time
  by: string;
}

/** Answer of the meal scan endpoint: what the food counter should see. */
export interface MealScanResult {
  result: 'ok' | 'already' | 'not_found' | 'wrong_event' | 'cancelled' | 'unknown_meal' | 'not_eligible';
  attendee?: Attendee;
  meal?: MealSlot;
  redemption?: MealRedemption;
  /** When result is 'already': the last earlier redemption of the same coupon. */
  previous?: MealRedemption;
  /** How many of this coupon the person has used (after this scan) and may use in total. */
  used?: number;
  allowed?: number;
  /** When result is 'wrong_event': the title of the event the pass belongs to. */
  otherEventTitle?: string;
  snapshot: EventSnapshot;
}

export interface MaterialItem {
  id: string;
  eventId: string;
  sessionId?: string;
  kind: 'slides' | 'photo' | 'recording' | 'guide';
  title: LocalizedText;
  description: LocalizedText;
  url: string;
  locked: boolean;
  uploadedAt: string;
}

export interface ChatSource {
  kind: 'agenda' | 'announcement' | 'block' | 'document' | 'admin_answer';
  label: string;
  refId?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'organizer';
  content: string;
  sources?: ChatSource[];
  needsEscalation?: boolean;
  escalationQuestion?: string;
  escalationSubmitted?: boolean;
  createdAt: string;
}

export interface UnansweredQuestion {
  id: string;
  eventId: string;
  question: string;
  language: Language;
  groupKey: string;
  askCount: number;
  status: 'new' | 'in_progress' | 'answered' | 'dismissed';
  answer?: string;
  answeredBy?: string;
  addedToKnowledge: boolean;
  createdAt: string;
  answeredAt?: string;
}

export interface RegistrationSource {
  id: string;
  eventId: string;
  name: string;
  kind: 'rest_api' | 'csv_export' | 'outlook_group';
  endpointOrFile: string;
  autoSync: boolean;
  lastSyncAt?: string;
  fieldMap: Record<string, string>;
}

export interface ImportPreviewRow {
  name: string;
  email: string;
  language: Language;
  company: string;
  diet?: string;
  action: 'new' | 'update' | 'duplicate' | 'invalid';
  reason?: string;
}

export interface ImportRun {
  id: string;
  sourceId: string;
  eventId: string;
  startedAt: string;
  added: number;
  updated: number;
  cancelled: number;
  errors: string[];
}

export interface CopilotOperation {
  op:
    | 'create_event_draft'
    | 'update_event'
    | 'add_block'
    | 'update_block'
    | 'toggle_block'
    | 'add_session'
    | 'update_session'
    | 'delete_session'
    | 'delay_session'
    | 'upsert_room'
    | 'upsert_speaker'
    | 'delete_speaker'
    | 'add_material'
    | 'announce'
    | 'answer_question'
    | 'checklist';
  summary: string;
  payload: Record<string, unknown>;
}

export interface CopilotChangeSet {
  id: string;
  prompt: string;
  explanation: string;
  operations: CopilotOperation[];
  status: 'pending' | 'applied' | 'discarded';
}

export interface CopilotConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface CopilotResponse {
  mode: 'clarify' | 'plan';
  assistantMessage: string;
  quickReplies?: string[];
  changeSet?: CopilotChangeSet;
}

export interface TechnicianSettings {
  eventId: string;
  customDomain: string;
  aiProvider: 'anthropic' | 'openai' | 'gemini';
  aiModel: string;
  dailyAiTokenLimit: number;
  webhookUrl: string;
  n8nSyncEnabled: boolean;
  dataRetentionDays: number;
}

export interface AuditEntry {
  id: string;
  eventId: string;
  actor: string;
  role: Role;
  action: string;
  timestamp: string;
  undoable: boolean;
}

export interface FeedbackSubmission {
  id: string;
  eventId: string;
  rating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  createdAt: string;
}

export interface EventSnapshot {
  event: EventRecord;
  venue: Venue;
  speakers: Speaker[];
  sessions: Session[];
  announcements: Announcement[];
  blocks: SiteBlock[];
  materials: MaterialItem[];
  attendees: Attendee[];
  questions: UnansweredQuestion[];
  feedback: FeedbackSubmission[];
  technician: TechnicianSettings;
  auditLog: AuditEntry[];
  /** Meals handed out with the meal pass QR. Missing in older data: use DEFAULT_MEALS from api-client. */
  meals?: MealSlot[];
  mealRedemptions?: MealRedemption[];
  topAiQueries?: Array<{ query: string; count: number }>;
  /**
   * Participant app tabs as edited in Studio → Site Builder (HTML + CSS from the visual editor), one page
   * per tab. A tab without a page shows the standard app screen.
   */
  sitePages?: Partial<Record<SiteTab, SitePage>>;
}

/** The participant app's tabs; each can get its own Site Builder page. */
export type SiteTab = 'home' | 'agenda' | 'materials' | 'meals' | 'ask' | 'settings';
export const SITE_TABS: SiteTab[] = ['home', 'agenda', 'materials', 'meals', 'ask', 'settings'];

/**
 * A tab page made in Site Builder. Elements with data-roomly-* attributes are filled live by the app;
 * data-roomly-slot="agenda" (etc.) is replaced by that live app screen.
 */
export interface SitePage {
  html: string;
  css: string;
  /** Google Fonts stylesheet URLs the page uses */
  fonts?: string[];
  updatedAt: string;
}

export interface LiveStreamPayload {
  type: 'snapshot' | 'session_updated' | 'announcement_added' | 'blocks_updated' | 'question_updated' | 'event_updated' | 'meal_redeemed' | 'meals_updated';
  eventId: string;
  timestamp: string;
  data?: unknown;
}
