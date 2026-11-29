import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.join(__dirname, '..', '..', '..');
const DATA_DIR = path.join(__dirname, '..', '..', '.data');
const DB_FILE = path.join(DATA_DIR, 'eventscape-dev-db.json');

function loadLocalEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadLocalEnv();

const PORT = Number(process.env.PORT || 8080);

const COMPANY_VENUES = [
  {
    id: 'venue-bct',
    name: 'Business Center Telecom (BCT1 & BCT2)',
    address: 'Moldavská cesta 8/A, 040 11 Košice',
    city: 'Košice',
    isCompanyVenue: true,
    wifiSsid: 'DT-Guest-5G',
    wifiNote: {
      en: 'Connect to DT-Guest-5G. Access code: TELEKOM2027 (employees: DT-Corp automatic).',
      sk: 'Pripojte sa na DT-Guest-5G. Heslo: TELEKOM2027 (zamestnanci: automaticky DT-Corp).',
      de: 'Verbinden Sie sich mit DT-Guest-5G. Code: TELEKOM2027 (Mitarbeitende: DT-Corp automatisch).',
    },
    parkingNote: {
      en: 'Visitor parking available in Garage BCT1, level -1 (register plate at reception).',
      sk: 'Parkovanie pre hostí v garáži BCT1, podlažie -1 (nahláste ŠPZ na recepcii).',
      de: 'Besucherparkplätze in der Tiefgarage BCT1, Ebene -1 (Kennzeichen am Empfang melden).',
    },
    rooms: [
      {
        id: 'room-aurel',
        venueId: 'venue-bct',
        name: 'BCT1 Aurel',
        building: 'BCT1',
        floor: 'Ground Floor',
        capacity: 220,
        directions: {
          en: 'Enter BCT1 main lobby, turn right past reception through the glass double doors.',
          sk: 'Vstúpte do hlavnej haly BCT1, za recepciou doprava cez sklenené dvojkrídlové dvere.',
          de: 'Haupteingang BCT1, nach dem Empfang rechts durch die Glasflügeltüren.',
        },
      },
      {
        id: 'room-congress',
        venueId: 'venue-bct',
        name: 'Congress Hall',
        building: 'BCT1',
        floor: '1st Floor',
        capacity: 110,
        directions: {
          en: 'Take central elevators or stairs to 1st floor; turn left following magenta signs.',
          sk: 'Vyvezte sa centrálnym výťahom na 1. poschodie a pokračujte doľava podľa magentového značenia.',
          de: 'Mit dem Hauptaufzug ins 1. OG fahren und links der Magenta-Beschilderung folgen.',
        },
      },
      {
        id: 'room-g031',
        venueId: 'venue-bct',
        name: 'G.0.31',
        building: 'BCT1',
        floor: 'Ground Floor (Wing G)',
        capacity: 65,
        directions: {
          en: 'Walk past the coffee bar toward Wing G; room G.0.31 is the second door on the left.',
          sk: 'Prejdite okolo kávového baru smerom ku krídlu G; miestnosť G.0.31 sú druhé dvere vľavo.',
          de: 'An der Kaffeebar vorbei Richtung Flügel G gehen; Raum G.0.31 ist die zweite Tür links.',
        },
      },
      {
        id: 'room-canteen',
        venueId: 'venue-bct',
        name: 'BCT2 Canteen Platz',
        building: 'BCT2',
        floor: 'Ground Floor',
        capacity: 250,
        directions: {
          en: 'Cross the courtyard connecting BCT1 and BCT2; Canteen Platz is straight ahead.',
          sk: 'Prejdite cez vnútorné nádvorie spájajúce BCT1 a BCT2; Canteen Platz je priamo pred vami.',
          de: 'Über den Innenhof zwischen BCT1 und BCT2 gehen; der Canteen Platz liegt direkt voraus.',
        },
      },
    ],
  },
  {
    id: 'venue-k2',
    name: 'Košice Hub K2',
    address: 'Žriedlová 13, 040 01 Košice',
    city: 'Košice',
    isCompanyVenue: true,
    wifiSsid: 'DT-Corp / DT-Guest',
    wifiNote: {
      en: 'Internal Entra ID devices connect automatically to DT-Corp.',
      sk: 'Firemné zariadenia s Entra ID sa pripoja automaticky na DT-Corp.',
      de: 'Interne Entra-ID-Geräte verbinden sich automatisch mit DT-Corp.',
    },
    parkingNote: {
      en: 'Underground garage K2, level -1, visitor bays 10–25.',
      sk: 'Podzemná garáž K2, podlažie -1, miesta pre hostí 10–25.',
      de: 'Tiefgarage K2, Ebene -1, Besucherplätze 10–25.',
    },
    rooms: [
      {
        id: 'room-k2-main',
        venueId: 'venue-k2',
        name: 'Room K2.1 Innovation Lab',
        building: 'K2',
        floor: '2nd Floor',
        capacity: 50,
        directions: {
          en: 'Take elevator B to 2nd floor, badge in at the Innovation Lab glass door.',
          sk: 'Výťahom B na 2. poschodie, priložte kartu pri dverách Innovation Lab.',
          de: 'Aufzug B ins 2. OG nehmen und am Innovation Lab mit dem Ausweis einchecken.',
        },
      },
    ],
  },
];

function createSeedDb() {
  return {
    undoStack: {},
    knowledgeExtra: {},
    events: [
      {
        event: {
          id: 'evt-tech-forward',
          slug: 'tech-forward-2027',
          title: { en: 'TECH FORWARD 2027', sk: 'TECH FORWARD 2027', de: 'TECH FORWARD 2027' },
          subtitle: {
            en: 'Beyond the Agenda — Reimagine the Digital Event Experience',
            sk: 'Za hranicami programu — Nová digitálna skúsenosť z podujatia',
            de: 'Beyond the Agenda — Das digitale Event-Erlebnis neu gedacht',
          },
          audience: 'external',
          type: 'conference',
          expectedAttendees: 200,
          internationalGuests: 30,
          date: '2027-05-12',
          startTime: '09:00',
          endTime: '17:30',
          phase: 'during',
          published: true,
          readinessPct: 92,
          languages: ['sk', 'en', 'de'],
          accessCode: 'TF2027',
          venueId: 'venue-bct',
          theme: { mode: 'light', primaryColor: '#e20074', accentGlow: false, logoText: 'TECH FORWARD' },
          owners: ['Alexandra Kostelnikova', 'Robert Ondejka'],
        },
        venue: COMPANY_VENUES[0],
        speakers: [
          {
            id: 'spk-alex',
            name: 'Alexandra Kostelnikova',
            role: 'Digital Experience Lead',
            company: 'Deutsche Telekom IT Solutions',
            avatarInitials: 'AK',
            bio: {
              en: 'Leads digital workplace & AI-driven event innovation across Central Europe.',
              sk: 'Vedie inovácie v oblasti digitálneho pracoviska a AI podujatí v strednej Európe.',
              de: 'Leitet Digital-Workplace- und KI-Event-Innovationen in Zentraleuropa.',
            },
          },
          {
            id: 'spk-robert',
            name: 'Robert Ondejka',
            role: 'Principal Platform Architect',
            company: 'Deutsche Telekom',
            avatarInitials: 'RO',
            bio: {
              en: 'Architect of resilient cloud-native platforms and real-time hybrid conference tooling.',
              sk: 'Architekt cloudových platforiem a hybridných nástrojov v reálnom čase.',
              de: 'Architekt für resiliente Cloud-Plattformen und Echtzeit-Event-Systeme.',
            },
          },
          {
            id: 'spk-marta',
            name: 'Dr. Marta Weber',
            role: 'VP Applied AI',
            company: 'T-Systems International',
            avatarInitials: 'MW',
            bio: {
              en: 'Specializes in enterprise RAG assistants, multilingual copilot UX, and AI governance.',
              sk: 'Špecialistka na firemných RAG asistentov, viacjazyčný AI UX a bezpečnosť AI.',
              de: 'Expertin für Enterprise-RAG-Assistenten, mehrsprachige Copilots und AI Governance.',
            },
          },
        ],
        sessions: [
          {
            id: 'sess-main',
            eventId: 'evt-tech-forward',
            title: {
              en: 'Main program: Keynotes & Telekom Vision',
              sk: 'Hlavný program: Úvodné prednášky a vízia Telekom',
              de: 'Hauptprogramm: Keynotes & Telekom Vision',
            },
            description: {
              en: 'Opening address by challenge owners, live architecture showcase, and international welcome.',
              sk: 'Otvorenie podujatia, predstavenie technologickej vízie a privítanie zahraničných hostí.',
              de: 'Eröffnung durch die Challenge Owners, Live-Showcase und Begrüßung der internationalen Gäste.',
            },
            track: 'Main Stage',
            roomId: 'room-aurel',
            speakerIds: ['spk-alex', 'spk-robert'],
            startTime: '09:00',
            endTime: '11:00',
            delayMin: 0,
            status: 'done',
            teamsUrl: 'https://teams.microsoft.com/l/meetup-join/tech-forward-main',
            materials: [
              {
                id: 'mat-keynote',
                title: { en: 'TECH FORWARD Keynote Deck.pdf', sk: 'Prezentácia úvodnej keynote.pdf', de: 'TECH FORWARD Keynote-Folien.pdf' },
                kind: 'slides',
                url: '#material-keynote',
                lockedUntilDone: true,
              },
            ],
          },
          {
            id: 'sess-b1',
            eventId: 'evt-tech-forward',
            title: {
              en: 'Breakout room session 1: Grounded AI Copilots',
              sk: 'Paralelná sekcia 1: Spoľahliví AI Copilot asistenti',
              de: 'Breakout-Session 1: Verlässliche KI-Copilots',
            },
            description: {
              en: 'Deep dive into zero-hallucination event chatbots with live tool calling and human escalation.',
              sk: 'Praktický pohľad na AI chatboty bez halucinácií s prepojením na organizátorov.',
              de: 'Deep Dive zu halluzinationsfreien Event-Chatbots mit Live-Tools und Eskalation.',
            },
            track: 'AI & Cloud',
            roomId: 'room-congress',
            speakerIds: ['spk-marta'],
            startTime: '11:00',
            endTime: '12:00',
            delayMin: 0,
            status: 'live',
            teamsUrl: 'https://teams.microsoft.com/l/meetup-join/tech-forward-b1',
            materials: [
              {
                id: 'mat-b1',
                title: { en: 'Grounded AI Architecture Slides.pdf', sk: 'Architektúra spoľahlivej AI.pdf', de: 'Grounded AI Architektur-Folien.pdf' },
                kind: 'slides',
                url: '#material-b1',
                lockedUntilDone: true,
              },
            ],
          },
          {
            id: 'sess-b2',
            eventId: 'evt-tech-forward',
            title: {
              en: 'Breakout room session 2: Reusable Event Blocks',
              sk: 'Paralelná sekcia 2: Znovupoužiteľný dizajn podujatí',
              de: 'Breakout-Session 2: Wiederverwendbare Event-Blöcke',
            },
            description: {
              en: 'How a single block-based builder adapts from a 30-person team day to a 300-guest conference.',
              sk: 'Ako jeden modulárny systém zvládne 30-členný tímový deň aj 300-člennú konferenciu.',
              de: 'Wie ein modularer Baukasten vom Team-Tag bis zur Konferenz mit 300 Gästen skaliert.',
            },
            track: 'Product & UX',
            roomId: 'room-g031',
            speakerIds: ['spk-robert'],
            startTime: '11:00',
            endTime: '12:00',
            delayMin: 0,
            status: 'live',
            teamsUrl: 'https://teams.microsoft.com/l/meetup-join/tech-forward-b2',
            materials: [],
          },
          {
            id: 'sess-lunch',
            eventId: 'evt-tech-forward',
            title: { en: 'Lunch break & Networking', sk: 'Obedná prestávka a networking', de: 'Mittagspause & Networking' },
            description: {
              en: 'Hot buffet with vegetarian, vegan and gluten-free options at Canteen Platz.',
              sk: 'Teplý bufet vrátane vegetariánskych, vegánskych a bezlepkových jedál v Canteen Platz.',
              de: 'Warmes Buffet mit vegetarischen, veganen und glutenfreien Optionen im Canteen Platz.',
            },
            track: 'Catering',
            roomId: 'room-canteen',
            speakerIds: [],
            startTime: '12:00',
            endTime: '13:00',
            delayMin: 0,
            status: 'scheduled',
            materials: [],
          },
          {
            id: 'sess-demos',
            eventId: 'evt-tech-forward',
            title: { en: 'Live Prototype Demos & Jury Pitch', sk: 'Živé ukážky prototypov a hodnotenie poroty', de: 'Live-Prototyp-Demos & Jury-Pitch' },
            description: {
              en: 'Interactive showcase judged on Functionality (35%), UX (25%), Reusability (20%), Innovation (20%).',
              sk: 'Interaktívna ukážka hodnotená podľa Funkčnosti (35%), UX (25%), Znovupoužiteľnosti (20%) a Inovácií (20%).',
              de: 'Interaktive Präsentation nach Funktionalität (35%), UX (25%), Wiederverwendbarkeit (20%), Innovation (20%).',
            },
            track: 'Main Stage',
            roomId: 'room-aurel',
            speakerIds: ['spk-alex', 'spk-robert', 'spk-marta'],
            startTime: '13:15',
            endTime: '15:00',
            delayMin: 0,
            status: 'scheduled',
            teamsUrl: 'https://teams.microsoft.com/l/meetup-join/tech-forward-demos',
            materials: [],
          },
        ],
        announcements: [
          {
            id: 'ann-1',
            eventId: 'evt-tech-forward',
            message: {
              en: 'Welcome to TECH FORWARD! Parallel breakout sessions start at 11:00 in Congress Hall and G.0.31.',
              sk: 'Vitajte na TECH FORWARD! Paralelné sekcie začínajú o 11:00 v Congress Hall a G.0.31.',
              de: 'Willkommen bei TECH FORWARD! Parallele Breakouts starten um 11:00 in Congress Hall und G.0.31.',
            },
            audience: 'all',
            severity: 'info',
            createdAt: '2027-05-12T10:50:00Z',
            author: 'Alexandra Kostelnikova',
          },
        ],
        blocks: [
          {
            id: 'blk-hero',
            eventId: 'evt-tech-forward',
            kind: 'hero',
            position: 0,
            enabled: true,
            visibleIn: ['before', 'during', 'after'],
            audience: 'all',
            title: { en: 'Hero', sk: 'Úvod', de: 'Hero' },
            config: { showCountdown: true },
            content: {
              en: { badge: 'DEUTSCHE TELEKOM · EXTERNAL CONFERENCE', highlight: '200 Attendees · 30 International Guests' },
              sk: { badge: 'DEUTSCHE TELEKOM · EXTERNÁ KONFERENCIA', highlight: '200 účastníkov · 30 zahraničných hostí' },
              de: { badge: 'DEUTSCHE TELEKOM · EXTERNE KONFERENZ', highlight: '200 Teilnehmende · 30 internationale Gäste' },
            },
          },
          {
            id: 'blk-announcements',
            eventId: 'evt-tech-forward',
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
            id: 'blk-rooms',
            eventId: 'evt-tech-forward',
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
            id: 'blk-practical',
            eventId: 'evt-tech-forward',
            kind: 'practical_info',
            position: 4,
            enabled: true,
            visibleIn: ['before', 'during'],
            audience: 'all',
            title: { en: 'Wi-Fi, Parking & Practical Info', sk: 'Wi-Fi, parkovanie a praktické info', de: 'WLAN, Parken & Infos' },
            config: {},
            content: {
              en: {
                wifi: 'DT-Guest-5G (passcode: TELEKOM2027)',
                parking: 'BCT1 Underground Garage, level -1. Validate ticket at main reception.',
                checkIn: 'Badge pickup open from 08:15 in BCT1 Main Lobby.',
              },
              sk: {
                wifi: 'DT-Guest-5G (heslo: TELEKOM2027)',
                parking: 'Podzemná garáž BCT1, podlažie -1. Lístok potvrďte na hlavnej recepcii.',
                checkIn: 'Registrácia a menovky od 08:15 v hlavnej hale BCT1.',
              },
              de: {
                wifi: 'DT-Guest-5G (Passwort: TELEKOM2027)',
                parking: 'Tiefgarage BCT1, Ebene -1. Ticket am Empfang entwerten lassen.',
                checkIn: 'Badge-Abholung ab 08:15 in der BCT1-Haupthalle.',
              },
            },
          },
          {
            id: 'blk-food',
            eventId: 'evt-tech-forward',
            kind: 'food',
            position: 5,
            enabled: true,
            visibleIn: ['during'],
            audience: 'all',
            title: { en: 'Food & Coffee', sk: 'Občerstvenie a káva', de: 'Verpflegung & Kaffee' },
            config: {},
            content: {
              en: {
                lunch: '12:00–13:00 in BCT2 Canteen Platz — Grilled chicken, vegan Thai curry, gluten-free salad bar.',
                coffee: 'Specialty coffee stations open all day in BCT1 Lobby & 1st Floor Foyer.',
              },
              sk: {
                lunch: '12:00–13:00 v BCT2 Canteen Platz — Grilované kura, vegánske thajské karí, bezlepkový šalátový bar.',
                coffee: 'Kávové stanice otvorené celý deň v hale BCT1 a na 1. poschodí.',
              },
              de: {
                lunch: '12:00–13:00 im BCT2 Canteen Platz — Gegrilltes Hähnchen, veganes Thai-Curry, glutenfreie Salatbar.',
                coffee: 'Kaffeestationen ganztägig in der BCT1-Lobby & im 1. OG.',
              },
            },
          },
          {
            id: 'blk-speakers',
            eventId: 'evt-tech-forward',
            kind: 'speakers',
            position: 7,
            enabled: true,
            visibleIn: ['before', 'during', 'after'],
            audience: 'all',
            title: { en: 'Speakers & Owners', sk: 'Rečníci a garanti', de: 'Speaker & Gastgeber' },
            config: { layout: 'grid' },
            content: { en: {}, sk: {}, de: {} },
          },
          {
            id: 'blk-faq',
            eventId: 'evt-tech-forward',
            kind: 'faq',
            position: 8,
            enabled: true,
            visibleIn: ['before', 'during', 'after'],
            audience: 'all',
            title: { en: 'FAQ', sk: 'Časté otázky', de: 'Häufige Fragen' },
            config: {},
            content: {
              en: {
                items: [
                  { q: 'Do I need to install a mobile app?', a: 'No! Roomly runs directly in your browser.' },
                  { q: 'When are speaker slides available?', a: 'Slides unlock automatically after each session finishes.' },
                ],
              },
              sk: {
                items: [
                  { q: 'Musím si inštalovať mobilnú aplikáciu?', a: 'Nie! Roomly funguje priamo v prehliadači.' },
                  { q: 'Kedy budú dostupné prezentácie?', a: 'Prezentácie sa odomknú automaticky po skončení sekcie.' },
                ],
              },
              de: {
                items: [
                  { q: 'Muss ich eine App installieren?', a: 'Nein! Roomly läuft direkt im Browser.' },
                  { q: 'Wann sind die Folien verfügbar?', a: 'Folien werden nach Session-Ende freigeschaltet.' },
                ],
              },
            },
          },
          {
            id: 'blk-contacts',
            eventId: 'evt-tech-forward',
            kind: 'contacts',
            position: 9,
            enabled: true,
            visibleIn: ['before', 'during', 'after'],
            audience: 'all',
            title: { en: 'Organizer Contacts', sk: 'Kontakty na organizátorov', de: 'Ansprechpartner' },
            config: {},
            content: {
              en: { desk: 'Helpdesk BCT1 Lobby · +421 55 123 4567 · events@telekom.sk' },
              sk: { desk: 'Infopult hala BCT1 · +421 55 123 4567 · events@telekom.sk' },
              de: { desk: 'Infodesks BCT1 Lobby · +421 55 123 4567 · events@telekom.sk' },
            },
          },
          {
            id: 'blk-feedback',
            eventId: 'evt-tech-forward',
            kind: 'feedback',
            position: 10,
            enabled: true,
            visibleIn: ['during', 'after'],
            audience: 'attendees_only',
            title: { en: 'Instant Feedback', sk: 'Rýchla spätná väzba', de: 'Direktes Feedback' },
            config: {},
            content: { en: {}, sk: {}, de: {} },
          },
        ],
        materials: [
          {
            id: 'mat-keynote',
            eventId: 'evt-tech-forward',
            sessionId: 'sess-main',
            kind: 'slides',
            title: { en: 'Main Program Keynote Slides', sk: 'Úvodná prezentácia hlavného programu', de: 'Keynote-Folien Hauptprogramm' },
            description: { en: 'Unlocked after 11:00 Main Program completion.', sk: 'Odomknuté po skončení hlavného programu.', de: 'Nach Hauptprogramm freigeschaltet.' },
            url: '#download-keynote',
            locked: false,
            uploadedAt: '2027-05-12T11:02:00Z',
          },
          {
            id: 'mat-b1',
            eventId: 'evt-tech-forward',
            sessionId: 'sess-b1',
            kind: 'slides',
            title: { en: 'Grounded AI Copilots Architecture', sk: 'Architektúra spoľahlivých AI Copilotov', de: 'Grounded AI Copilots Architektur' },
            description: { en: 'Unlocks automatically when Breakout Room 1 ends at 12:00.', sk: 'Odomkne sa automaticky o 12:00.', de: 'Wird um 12:00 freigeschaltet.' },
            url: '#download-b1',
            locked: true,
            uploadedAt: '2027-05-12T08:30:00Z',
          },
          {
            id: 'mat-photos',
            eventId: 'evt-tech-forward',
            kind: 'photo',
            title: { en: 'Morning Keynote & Lobby Gallery (24 photos)', sk: 'Galéria z rannej keynote (24 fotiek)', de: 'Fotogalerie Keynote (24 Bilder)' },
            description: { en: 'Curated event highlights uploaded by the DT media team.', sk: 'Výber fotografií od mediálneho tímu Deutsche Telekom.', de: 'Ausgewählte Event-Highlights vom DT-Medienteam.' },
            url: '#gallery',
            locked: false,
            uploadedAt: '2027-05-12T11:15:00Z',
          },
        ],
        attendees: [
          { id: 'att-1', eventId: 'evt-tech-forward', name: 'Elena Kováčová', email: 'elena.kovacova@telekom.sk', language: 'sk', company: 'Deutsche Telekom IT Solutions', diet: 'Vegetarian', status: 'active', source: 'outlook', personalToken: 'tok-elena-2027', starredSessionIds: ['sess-b1', 'sess-demos'] },
          { id: 'att-2', eventId: 'evt-tech-forward', name: 'Lukas Schneider', email: 'lukas.schneider@t-systems.de', language: 'de', company: 'T-Systems International', diet: 'None', status: 'active', source: 'api', personalToken: 'tok-lukas-2027', starredSessionIds: ['sess-b2'] },
          { id: 'att-3', eventId: 'evt-tech-forward', name: 'Sofia Novak', email: 'sofia.novak@partner-tech.eu', language: 'en', company: 'CloudPartner EU', diet: 'Gluten-free', status: 'invited', source: 'csv', personalToken: 'tok-sofia-2027', starredSessionIds: [] },
        ],
        questions: [
          {
            id: 'q-1',
            eventId: 'evt-tech-forward',
            question: 'Is there an electrical charging station for EVs in the visitor garage?',
            language: 'en',
            groupKey: 'ev-charging',
            askCount: 3,
            status: 'new',
            addedToKnowledge: false,
            createdAt: '2027-05-12T10:42:00Z',
          },
        ],
        feedback: [
          {
            id: 'fb-1',
            eventId: 'evt-tech-forward',
            rating: 5,
            comment: 'Super fast mobile agenda and clear room directions without installing anything!',
            createdAt: '2027-05-12T11:05:00Z',
          },
        ],
        technician: {
          eventId: 'evt-tech-forward',
          customDomain: 'techforward.events.telekom.sk',
          aiProvider: 'anthropic',
          aiModel: 'claude-sonnet-4-20250514',
          dailyAiTokenLimit: 250000,
          webhookUrl: 'https://n8n.internal.telekom/webhook/eventscape-sync',
          n8nSyncEnabled: false,
          dataRetentionDays: 90,
        },
        auditLog: [
          {
            id: 'aud-1',
            eventId: 'evt-tech-forward',
            actor: 'Alexandra Kostelnikova',
            role: 'admin',
            action: 'Published event site TECH FORWARD 2027',
            timestamp: '2027-05-12T08:00:00Z',
            undoable: false,
          },
        ],
      },
      {
        event: {
          id: 'evt-internal-k2',
          slug: 'ai-cloud-teamday-k2',
          title: { en: 'AI & Cloud Team Day Košice', sk: 'AI & Cloud Tímový deň Košice', de: 'AI & Cloud Team-Tag Košice' },
          subtitle: { en: 'Internal Engineering Alignment · Room K2.1', sk: 'Interný inžiniersky workshop · Miestnosť K2.1', de: 'Internes Engineering-Alignment · Raum K2.1' },
          audience: 'internal',
          type: 'team_day',
          expectedAttendees: 42,
          internationalGuests: 0,
          date: '2027-05-12',
          startTime: '13:30',
          endTime: '17:00',
          phase: 'before',
          published: true,
          readinessPct: 86,
          languages: ['sk', 'en', 'de'],
          accessCode: 'AI2026',
          venueId: 'venue-k2',
          theme: { mode: 'light', primaryColor: '#e20074', accentGlow: false, logoText: 'DT INTERNAL' },
          owners: ['Robert Ondejka'],
        },
        venue: COMPANY_VENUES[1],
        speakers: [
          {
            id: 'spk-robert',
            name: 'Robert Ondejka',
            role: 'Principal Platform Architect',
            company: 'Deutsche Telekom',
            avatarInitials: 'RO',
            bio: { en: 'Platform architecture & Kubernetes reliability.', sk: 'Platformová architektúra a Kubernetes.', de: 'Plattformarchitektur & Kubernetes.' },
          },
        ],
        sessions: [
          {
            id: 'sess-k2-1',
            eventId: 'evt-internal-k2',
            title: { en: 'Q2 Cloud Roadmap & Demo', sk: 'Q2 Cloud Roadmapa a Demo', de: 'Q2 Cloud-Roadmap & Demo' },
            description: { en: 'Internal employee review of platform milestones.', sk: 'Interné zhrnutie míľnikov platformy.', de: 'Interner Rückblick auf Plattform-Meilensteine.' },
            track: 'Engineering',
            roomId: 'room-k2-main',
            speakerIds: ['spk-robert'],
            startTime: '13:30',
            endTime: '15:00',
            delayMin: 0,
            status: 'scheduled',
            teamsUrl: 'https://teams.microsoft.com/l/meetup-join/k2-roadmap',
            materials: [],
          },
        ],
        announcements: [],
        blocks: [
          {
            id: 'blk-k2-hero',
            eventId: 'evt-internal-k2',
            kind: 'hero',
            position: 0,
            enabled: true,
            visibleIn: ['before', 'during', 'after'],
            audience: 'all',
            title: { en: 'Hero', sk: 'Úvod', de: 'Hero' },
            config: { showCountdown: true },
            content: {
              en: { badge: 'INTERNAL · MICROSOFT ENTRA ID', highlight: '42 Employees · Košice Hub K2' },
              sk: { badge: 'INTERNÉ · MICROSOFT ENTRA ID', highlight: '42 zamestnancov · Košice Hub K2' },
              de: { badge: 'INTERN · MICROSOFT ENTRA ID', highlight: '42 Mitarbeitende · Košice Hub K2' },
            },
          },
          {
            id: 'blk-k2-rooms',
            eventId: 'evt-internal-k2',
            kind: 'rooms_directions',
            position: 2,
            enabled: true,
            visibleIn: ['before', 'during'],
            audience: 'all',
            title: { en: 'Room K2 Directions', sk: 'Navigácia do K2', de: 'Weg zu Raum K2' },
            config: {},
            content: { en: {}, sk: {}, de: {} },
          },
        ],
        materials: [],
        attendees: [],
        questions: [],
        feedback: [],
        technician: {
          eventId: 'evt-internal-k2',
          customDomain: 'k2-teamday.intranet.telekom',
          aiProvider: 'anthropic',
          aiModel: 'claude-sonnet-4-20250514',
          dailyAiTokenLimit: 100000,
          webhookUrl: '',
          n8nSyncEnabled: false,
          dataRetentionDays: 30,
        },
        auditLog: [],
      },
    ],
  };
}

// Blocks removed from the product: "Happening now / Up next" and "Agenda preview" only repeated
// the Agenda tab; "Travel & International" was not wanted. Never stored, never added, and
// dropped from older saved data. Keep in sync with REMOVED_BLOCK_KINDS in packages/blocks.
const REMOVED_BLOCK_KINDS = new Set(['now_next', 'agenda', 'travel_international']);
const withoutRemovedBlocks = (blocks) => (Array.isArray(blocks) ? blocks.filter((b) => !REMOVED_BLOCK_KINDS.has(b?.kind)) : blocks);

function loadDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const saved = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      let changed = false;
      for (const snap of saved.events || []) {
        const kept = withoutRemovedBlocks(snap.blocks);
        if (kept && kept.length !== snap.blocks.length) {
          snap.blocks = kept;
          changed = true;
        }
      }
      if (changed) persistDb(saved);
      return saved;
    }
  } catch {
    // ignore corrupt file
  }
  const seed = createSeedDb();
  persistDb(seed);
  return seed;
}

function persistDb(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

const db = loadDb();
const sseClients = new Map(); // eventId -> Set<res>

function emitSse(eventId, type, data = {}) {
  const clients = sseClients.get(eventId);
  if (!clients) return;
  const payload = JSON.stringify({
    type,
    eventId,
    timestamp: new Date().toISOString(),
    data,
  });
  for (const res of clients) {
    res.write(`data: ${payload}\n\n`);
  }
}

function addMinutes(hhmm, delta) {
  const [h, m] = hhmm.split(':').map(Number);
  const total = ((h * 60 + m + delta) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  });
  res.end(JSON.stringify(data));
}

function pick(obj, lang) {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  return obj[lang] || obj.en || obj.sk || obj.de || '';
}

function answerGroundedChat(snap, question, lang) {
  const q = question.toLowerCase();
  const extraKnowledge = db.knowledgeExtra[snap.event.id] || [];

  // 1. Check answered admin knowledge entries first
  for (const k of extraKnowledge) {
    const words = k.keywords.filter((w) => w.length > 3);
    if (words.some((w) => q.includes(w))) {
      return {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: k.answer,
        sources: [{ kind: 'admin_answer', label: 'Organizers knowledge base' }],
        createdAt: new Date().toISOString(),
      };
    }
  }

  // 2. Announcements
  if (q.includes('announce') || q.includes('oznam') || q.includes('mitteilung') || q.includes('delay') || q.includes('late') || q.includes('mešk')) {
    if (snap.announcements.length > 0) {
      const latest = snap.announcements[0];
      return {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: pick(latest.message, lang),
        sources: [{ kind: 'announcement', label: `Announcement · ${latest.author}` }],
        createdAt: new Date().toISOString(),
      };
    }
  }

  // 3. Agenda / Lunch / Now / Next / Session time
  if (q.includes('lunch') || q.includes('obed') || q.includes('mittag') || q.includes('food') || q.includes('eat')) {
    const lunchSess = snap.sessions.find((s) =>
      `${s.title.en} ${s.track}`.toLowerCase().includes('lunch')
    );
    const foodBlk = snap.blocks.find((b) => b.kind === 'food');
    const room = snap.venue.rooms.find((r) => r.id === lunchSess?.roomId);
    const delayInfo = lunchSess?.delayMin ? ` (delayed +${lunchSess.delayMin} min from ${lunchSess.originalStartTime})` : '';
    const menu = foodBlk?.content?.[lang]?.lunch || foodBlk?.content?.en?.lunch || '';
    if (lunchSess) {
      return {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: `${pick(lunchSess.title, lang)}: ${lunchSess.startTime}–${lunchSess.endTime}${delayInfo} · ${room?.name || ''}. ${menu}`,
        sources: [
          { kind: 'agenda', label: 'Live Agenda (get_session)' },
          ...(menu ? [{ kind: 'block', label: 'Food & Coffee block' }] : []),
        ],
        createdAt: new Date().toISOString(),
      };
    }
  }

  if (q.includes('now') || q.includes('teraz') || q.includes('gerade') || q.includes('next') || q.includes('program') || q.includes('agenda') || q.includes('when')) {
    const live = snap.sessions.filter((s) => s.status === 'live');
    const upcoming = snap.sessions.filter((s) => s.status === 'scheduled').slice(0, 2);
    const summary = [...live, ...upcoming]
      .map((s) => {
        const room = snap.venue.rooms.find((r) => r.id === s.roomId)?.name || s.roomId;
        const del = s.delayMin ? ` (+${s.delayMin}m)` : '';
        return `• ${s.startTime}–${s.endTime}${del}: ${pick(s.title, lang)} (${room})`;
      })
      .join('\n');
    return {
      id: `msg-${Date.now()}`,
      role: 'assistant',
      content: summary || 'No scheduled sessions left today.',
      sources: [{ kind: 'agenda', label: 'Live Agenda (get_now)' }],
      createdAt: new Date().toISOString(),
    };
  }

  // 4. Wi-Fi / Parking / Rooms
  if (q.includes('wifi') || q.includes('wi-fi') || q.includes('internet') || q.includes('heslo') || q.includes('pass')) {
    return {
      id: `msg-${Date.now()}`,
      role: 'assistant',
      content: `${snap.venue.wifiSsid || 'DT-Guest'} — ${pick(snap.venue.wifiNote, lang)}`,
      sources: [{ kind: 'block', label: 'Practical Info block' }],
      createdAt: new Date().toISOString(),
    };
  }

  if (q.includes('park') || q.includes('garage') || q.includes('car') || q.includes('auto')) {
    return {
      id: `msg-${Date.now()}`,
      role: 'assistant',
      content: pick(snap.venue.parkingNote, lang),
      sources: [{ kind: 'block', label: 'Practical Info block' }],
      createdAt: new Date().toISOString(),
    };
  }

  for (const room of snap.venue.rooms) {
    if (q.includes(room.name.toLowerCase()) || (room.name.toLowerCase().includes('g.0.31') && q.includes('0.31'))) {
      return {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: `${room.name} (${room.building}, ${room.floor}): ${pick(room.directions, lang)}`,
        sources: [{ kind: 'block', label: 'Rooms & Directions block' }],
        createdAt: new Date().toISOString(),
      };
    }
  }

  if (q.includes('room') || q.includes('where') || q.includes('miest') || q.includes('kde') || q.includes('raum') || q.includes('wo')) {
    const roomsText = snap.venue.rooms
      .map((r) => `• ${r.name} (${r.building}, ${r.floor}): ${pick(r.directions, lang)}`)
      .join('\n');
    return {
      id: `msg-${Date.now()}`,
      role: 'assistant',
      content: roomsText,
      sources: [{ kind: 'block', label: 'Rooms & Directions block' }],
      createdAt: new Date().toISOString(),
    };
  }

  // 5. Fallback: strictly decline guessing & offer escalation per VISION.md §7.1
  const declineMsg =
    lang === 'sk'
      ? 'Túto informáciu zatiaľ nemám v overených údajoch podujatia. Mám vašu otázku poslať organizátorom?'
      : lang === 'de'
      ? 'Dazu habe ich noch keine verifizierte Information in den Event-Daten. Soll ich Ihre Frage an die Organisatoren senden?'
      : "I don't have this information yet in the verified event data. Shall I send your question to the organizers?";

  return {
    id: `msg-${Date.now()}`,
    role: 'assistant',
    content: declineMsg,
    sources: [],
    needsEscalation: true,
    escalationQuestion: question,
    createdAt: new Date().toISOString(),
  };
}

function buildCopilotPlan(snap, prompt) {
  const lower = prompt.toLowerCase();
  const ops = [];

  // A delay: "late", "delay", "+10 min", Slovak "mešká", German "später".
  const isDelay = /\blate\b|delay|\d+\s*min|mešk|spät/.test(lower);
  const isAddSession = /\b(add|new|create)\b.*\bsession\b|\bq&a\b/.test(lower);
  if (isDelay) {
    const minsMatch = prompt.match(/(\d+)/);
    const deltaMin = minsMatch ? Number(minsMatch[1]) : 10;
    const normalizedPrompt = lower.trim();
    const matchedByTitle = snap.sessions.find((s) =>
      [s.title?.en, s.title?.sk, s.title?.de]
        .filter(Boolean)
        .some((name) => name.trim().length > 2 && normalizedPrompt.includes(name.trim().toLowerCase()))
    );
    const matchedRoom = snap.venue.rooms.find(
      (r) => r.name && normalizedPrompt.includes(r.name.trim().toLowerCase())
    );
    const matchedByRoom = matchedRoom
      ? snap.sessions.find((s) => s.roomId === matchedRoom.id && s.status === 'scheduled') ||
        snap.sessions.find((s) => s.roomId === matchedRoom.id)
      : undefined;
    const targetSession =
      matchedByTitle ||
      matchedByRoom ||
      snap.sessions.find((s) =>
        lower.includes('lunch') || lower.includes('obed') || lower.includes('dinner')
          ? `${s.title.en} ${s.track}`.toLowerCase().includes('lunch')
          : false
      ) ||
      snap.sessions.find((s) => s.status === 'scheduled') ||
      snap.sessions[0];

    if (targetSession) {
      ops.push({
        op: 'delay_session',
        summary: `Shift "${targetSession.title.en}" by +${deltaMin} min (${targetSession.startTime} → ${addMinutes(targetSession.startTime, deltaMin)})`,
        payload: { sessionId: targetSession.id, deltaMin, shiftFollowing: false },
      });
      ops.push({
        op: 'announce',
        summary: `Broadcast multilingual announcement (EN/SK/DE): "${targetSession.title.en} +${deltaMin} min"`,
        payload: {
          severity: 'warning',
          audience: 'all',
          message: {
            en: `Schedule update: ${targetSession.title.en} starts ${deltaMin} min later (${addMinutes(targetSession.startTime, deltaMin)}).`,
            sk: `Zmena programu: ${targetSession.title.sk} začína o ${deltaMin} min neskôr (${addMinutes(targetSession.startTime, deltaMin)}).`,
            de: `Programmänderung: ${targetSession.title.de} beginnt ${deltaMin} Min. später (${addMinutes(targetSession.startTime, deltaMin)}).`,
          },
        },
      });
    }
  } else if (lower.includes('parking') || lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('block')) {
    ops.push({
      op: 'add_block',
      summary: 'Enable & move Practical Info (Wi-Fi & Parking) block to position 1',
      payload: { kind: 'practical_info', position: 1 },
    });
  } else if (lower.includes('missing') || lower.includes('publish') || lower.includes('readiness') || lower.includes('check')) {
    ops.push({
      op: 'checklist',
      summary: `Readiness ${snap.event.readinessPct}%: All rooms have text directions; ${snap.questions.filter((q) => q.status === 'new').length} unanswered participant question(s) in Inbox.`,
      payload: {},
    });
  } else if (isAddSession) {
    ops.push({
      op: 'add_session',
      summary: 'Add new 45-min interactive Q&A session at 15:15 in BCT1 Aurel',
      payload: {
        title: { en: 'Open Networking & Q&A', sk: 'Otvorený networking a Q&A', de: 'Offenes Networking & Q&A' },
        startTime: '15:15',
        endTime: '16:00',
        roomId: snap.venue.rooms[0]?.id || 'room-aurel',
        track: 'Community',
      },
    });
  }

  return {
    id: `cs-${Date.now()}`,
    prompt,
    explanation: `Preview for ${snap.event.title.en}: ${ops.length} change${ops.length === 1 ? '' : 's'}.`,
    operations: ops,
    status: 'pending',
  };
}

let cachedDiscoveredModel = '';

// LLM_* names are documented in .env.example; AI_* names are accepted too (the local .env uses them).
function getLlmConfig() {
  return {
    apiKey: (process.env.LLM_API_KEY || process.env.AI_API_KEY || '').trim(),
    baseUrl: (process.env.LLM_BASE_URL || process.env.AI_BASE_URL || '').trim().replace(/\/+$/, ''),
    model: (process.env.LLM_MODEL || process.env.AI_MODEL || '').trim(),
  };
}

function buildChatEndpoint(baseUrl) {
  if (!baseUrl) return '';
  if (baseUrl.endsWith('/chat/completions') || baseUrl.endsWith('/api/chat')) return baseUrl;
  if (baseUrl.endsWith('/v1') || baseUrl.endsWith('/api')) return `${baseUrl}/chat/completions`;
  return `${baseUrl}/v1/chat/completions`;
}

async function resolveLlmModel(chatEndpoint, apiKey, explicitModel, techModel) {
  if (explicitModel) return explicitModel;
  if (techModel && !techModel.toLowerCase().includes('claude') && !techModel.toLowerCase().includes('gpt-4')) {
    return techModel;
  }
  if (cachedDiscoveredModel) return cachedDiscoveredModel;
  if (chatEndpoint.endsWith('/chat/completions')) {
    try {
      const modelsUrl = chatEndpoint.replace(/\/chat\/completions$/, '/models');
      const res = await fetch(modelsUrl, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const data = await res.json();
        const first = data?.data?.[0]?.id || data?.models?.[0]?.name;
        if (first) {
          cachedDiscoveredModel = String(first);
          return cachedDiscoveredModel;
        }
      }
    } catch {
      // ignore discovery failures and fall back below
    }
  }
  return 'default';
}

function extractJsonObject(raw) {
  const cleaned = String(raw || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

async function callLlmJson({ systemPrompt, userPrompt, technicianModel }) {
  const { apiKey, baseUrl, model } = getLlmConfig();
  if (!apiKey || !baseUrl) return null;
  const endpoint = buildChatEndpoint(baseUrl);
  const chosenModel = await resolveLlmModel(endpoint, apiKey, model, technicianModel);
  const isOllama = endpoint.endsWith('/api/chat');
  const payload = isOllama
    ? {
        model: chosenModel,
        stream: false,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }
    : {
        model: chosenModel,
        temperature: 0.1,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      };

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content ?? data?.message?.content ?? '';
    return { parsed: extractJsonObject(content), model: chosenModel };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Real photos for AI designs (port of web-builder/src/photos.ts, server side).
// The model never invents image URLs: it writes a short search query and we find an openly
// licensed photo on Openverse, then Wikimedia Commons (no API key needed).
// ---------------------------------------------------------------------------
const photoCache = new Map();
const PHOTO_STOPWORDS = new Set(['the', 'and', 'with', 'for', 'from', 'into', 'over', 'under', 'near', 'photo', 'image', 'picture', 'of', 'at', 'on', 'in', 'a', 'an']);

async function searchOpenversePhotos(query) {
  const params = new URLSearchParams({ q: query, page_size: '8', mature: 'false' });
  const res = await fetch(`https://api.openverse.org/v1/images/?${params}`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`openverse ${res.status}`);
  const json = await res.json();
  return (json.results ?? []).map((r) => ({ url: r.url, width: r.width, height: r.height }));
}

async function searchWikimediaPhotos(query) {
  const params = new URLSearchParams({
    action: 'query', generator: 'search', gsrsearch: `${query} filetype:bitmap`, gsrnamespace: '6',
    gsrlimit: '6', prop: 'imageinfo', iiprop: 'url|size', iiurlwidth: '1600', format: 'json', origin: '*',
  });
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
    signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': 'RoomlyDevApi/0.1 (event site builder)' },
  });
  if (!res.ok) throw new Error(`wikimedia ${res.status}`);
  const json = await res.json();
  return Object.values(json.query?.pages ?? {}).map((p) => ({
    url: p.imageinfo?.[0]?.thumburl ?? p.imageinfo?.[0]?.url,
    width: p.imageinfo?.[0]?.thumbwidth,
    height: p.imageinfo?.[0]?.thumbheight,
  }));
}

function rankPhotos(list) {
  const score = (f) => {
    if (!f.url || /\.(svg|gif)(\?|$)/i.test(f.url)) return -1;
    const w = f.width ?? 0;
    const ratio = f.height ? w / f.height : 1.4;
    return (w >= 800 ? 2 : w >= 500 ? 1 : 0) + (ratio >= 1 && ratio <= 2 ? 1 : 0);
  };
  return list.filter((f) => score(f) >= 0).sort((a, b) => score(b) - score(a));
}

async function photoLoads(url) {
  try {
    const res = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(6000), headers: { Range: 'bytes=0-1023' } });
    const type = res.headers.get('content-type') || '';
    return res.ok && type.startsWith('image/');
  } catch {
    return false;
  }
}

/** Finds a real photo URL for a short English description; '' if nothing loads. Never throws. */
async function findPhotoUrl(query) {
  const q = String(query || '').trim().toLowerCase().slice(0, 80);
  if (!q) return '';
  if (photoCache.has(q)) return photoCache.get(q);
  const words = q.split(/\s+/).filter((w) => w.length > 2 && !PHOTO_STOPWORDS.has(w));
  const variants = [...new Set([q, words.slice(0, 3).join(' '), words.slice(0, 2).join(' ')])].filter(Boolean);
  for (const v of variants) {
    for (const search of [searchOpenversePhotos, searchWikimediaPhotos]) {
      try {
        for (const c of rankPhotos(await search(v)).slice(0, 4)) {
          if (await photoLoads(c.url)) {
            photoCache.set(q, c.url);
            return c.url;
          }
        }
      } catch {
        // next source
      }
    }
  }
  return '';
}

// ---------------------------------------------------------------------------
// Site Builder AI: restyle ONE event's participant site from a prompt.
// Returns a proposal (theme + blocks) — nothing is saved until Studio applies it.
// Keep DESIGN_TOKENS in sync with packages/blocks/src/design.tsx.
// ---------------------------------------------------------------------------
const DESIGN_TOKENS = {
  '--dt-magenta': 'accent: main buttons, active tab, live state (#e20074)',
  '--dt-magenta-hover': 'accent hover (#c00063)',
  '--dt-magenta-light': 'accent used as text, must read on cards (#c00063)',
  '--dt-magenta-soft': 'accent tint behind chips and announcements (#fce6f2)',
  '--dt-magenta-border': 'accent tint border (#f3b3d4)',
  '--dt-hero-bg': 'event header card background (#e20074); any CSS background value',
  '--dt-bg': 'page background (#f4f4f4)',
  '--dt-bg-elevated': 'top bar and bottom tab bar (#ffffff)',
  '--dt-bg-card': 'cards (#ffffff)',
  '--dt-bg-input': 'inner boxes inside cards (#f7f7f7)',
  '--dt-border': 'hairlines (#e3e3e3)',
  '--dt-border-strong': 'stronger borders (#cfcfcf)',
  '--dt-text': 'main text (#191919)',
  '--dt-text-secondary': 'secondary text (#4b4b4b)',
  '--dt-text-muted': 'muted text (#6b6b6b)',
  '--dt-radius-sm': 'small radius (8px)',
  '--dt-radius-md': 'medium radius (12px)',
  '--dt-radius-lg': 'card radius (14px)',
  '--dt-font-sans': "font stack ('Figtree', system-ui, sans-serif)",
  '--dt-shadow': 'card shadow',
};
const SAFE_CSS_VALUE = /^[^{};<>]{1,200}$/;

function sanitizeEventCss(css) {
  return String(css || '')
    .slice(0, 20000)
    .replace(/<\/?style[^>]*>/gi, '')
    .replace(/@import[^;]*;?/gi, '')
    .replace(/expression\s*\(/gi, '')
    .replace(/javascript:/gi, '');
}

/** First line of defence for AI-written section HTML (the browser sanitizes again with an allow-list). */
function sanitizeSectionHtmlServer(html) {
  return String(html || '')
    .slice(0, 40000)
    .replace(/<\s*(script|style|iframe|object|embed|form|link|meta)[\s\S]*?(<\/\s*\1\s*>|\/?>)/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

/** Replaces every photo:<query> (in src="…" or url('…')) with a real photo URL found online. */
async function resolvePhotoRefs(html) {
  const re = /photo:([^"')<>]+)/gi;
  const queries = [...new Set([...String(html).matchAll(re)].map((m) => m[1].trim()))].slice(0, 6);
  if (!queries.length) return { html, missing: [] };
  const urls = await Promise.all(queries.map((q) => findPhotoUrl(q)));
  const map = new Map(queries.map((q, i) => [q, urls[i]]));
  const fallback =
    'data:image/svg+xml,' +
    encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="700"><rect width="1200" height="700" fill="#2b2f36"/></svg>');
  return {
    html: String(html).replace(re, (m, q) => map.get(q.trim()) || fallback),
    missing: queries.filter((q) => !map.get(q)),
  };
}

function summarizeBlocksForDesign(blocks, lang = 'en') {
  return [...blocks]
    .sort((a, b) => a.position - b.position)
    .map((b) => {
      const content = (b.content && (b.content[lang] || b.content.en)) || {};
      const fields = {};
      for (const [k, v] of Object.entries(content)) {
        if (typeof v === 'string') fields[k] = b.kind === 'custom' && k === 'html' ? v.slice(0, 6000) : v.slice(0, 160);
        else if (Array.isArray(v)) fields[k] = `[${v.length} items]`;
      }
      return { id: b.id, kind: b.kind, title: b.title, enabled: b.enabled, position: b.position, fields };
    });
}

function applyDesignProposal(baseTheme, baseBlocks, out, selectedBlockId) {
  const theme = { ...baseTheme };
  const changes = [];

  if (out.designTokens && typeof out.designTokens === 'object') {
    const tokens = { ...(theme.designTokens || {}) };
    for (const [k, v] of Object.entries(out.designTokens)) {
      if (!(k in DESIGN_TOKENS)) continue;
      if (v === '' || v === null) delete tokens[k];
      else if (typeof v === 'string' && SAFE_CSS_VALUE.test(v.trim())) tokens[k] = v.trim();
    }
    theme.designTokens = tokens;
  }
  if (typeof out.designFont === 'string') {
    const f = out.designFont.trim();
    if (!f) delete theme.designFont;
    else if (/^[A-Za-z0-9 ]{2,40}$/.test(f)) theme.designFont = f;
  }
  if (typeof out.customCss === 'string') theme.customCss = sanitizeEventCss(out.customCss);
  if (typeof out.mode === 'string' && (out.mode === 'light' || out.mode === 'dark')) theme.mode = out.mode;

  let blocks = baseBlocks.map((b) => ({ ...b }));

  // Option C: free sections ("custom" blocks with AI-written HTML) may be added, rewritten, removed.
  if (Array.isArray(out.removeBlocks)) {
    for (const id of out.removeBlocks) {
      const blk = blocks.find((b) => b.id === id);
      if (blk && blk.kind === 'custom' && (!selectedBlockId || id === selectedBlockId)) blocks = blocks.filter((b) => b.id !== id);
    }
  }
  if (Array.isArray(out.addSections)) {
    const anchor = selectedBlockId ? blocks.find((b) => b.id === selectedBlockId) : null;
    out.addSections.slice(0, 4).forEach((sec, n) => {
      if (!sec || typeof sec.html !== 'string' || !sec.html.trim()) return;
      const html = sanitizeSectionHtmlServer(sec.html);
      const title = { en: 'Section', sk: 'Sekcia', de: 'Abschnitt' };
      if (sec.title && typeof sec.title === 'object') for (const l of ['en', 'sk', 'de']) if (typeof sec.title[l] === 'string' && sec.title[l].trim()) title[l] = sec.title[l].trim().slice(0, 80);
      const position =
        typeof sec.position === 'number' && Number.isFinite(sec.position)
          ? sec.position - 0.5 + n * 0.01
          : anchor
          ? anchor.position + 0.5 + n * 0.01
          : blocks.length + n;
      blocks.push({
        id: `blk-section-${Date.now().toString(36)}-${n}`,
        eventId: blocks[0]?.eventId,
        kind: 'custom',
        position,
        enabled: true,
        visibleIn: ['before', 'during', 'after'],
        audience: 'all',
        title,
        config: { madeBy: 'ai' },
        content: { en: { html }, sk: { html }, de: { html } },
      });
    });
  }

  if (Array.isArray(out.blocks)) {
    for (const patch of out.blocks) {
      if (!patch || typeof patch.id !== 'string') continue;
      if (selectedBlockId && patch.id !== selectedBlockId) continue; // only the picked block may change
      const blk = blocks.find((b) => b.id === patch.id);
      if (!blk) continue; // option A: no new blocks, no kind changes
      if (typeof patch.enabled === 'boolean') blk.enabled = patch.enabled;
      if (typeof patch.position === 'number' && Number.isFinite(patch.position)) blk.position = patch.position - 0.5;
      if (patch.title && typeof patch.title === 'object') {
        blk.title = { ...blk.title };
        for (const l of ['en', 'sk', 'de']) if (typeof patch.title[l] === 'string' && patch.title[l].trim()) blk.title[l] = patch.title[l].trim().slice(0, 120);
      }
      if (patch.content && typeof patch.content === 'object') {
        const content = { ...(blk.content || {}) };
        for (const l of ['en', 'sk', 'de']) {
          const next = patch.content[l];
          if (!next || typeof next !== 'object') continue;
          const cur = { ...(content[l] || content.en || {}) };
          for (const [k, v] of Object.entries(next)) {
            // free sections: the AI may rewrite their whole HTML
            if (blk.kind === 'custom' && k === 'html' && typeof v === 'string') cur.html = sanitizeSectionHtmlServer(v);
            // only existing text fields: the live structure of a block stays as it is
            else if (typeof cur[k] === 'string' && typeof v === 'string') cur[k] = v.slice(0, 2000);
          }
          content[l] = cur;
        }
        blk.content = content;
      }
    }
    blocks = blocks.sort((a, b) => a.position - b.position).map((b, i) => ({ ...b, position: i }));
  }
  if (Array.isArray(out.changes)) for (const c of out.changes) if (typeof c === 'string' && c.trim()) changes.push(c.trim().slice(0, 160));
  return { theme, blocks, changes };
}

async function designEventWithLlm(snap, { prompt, selectedBlockId, draft, lang }) {
  const baseTheme = (draft && draft.theme) || snap.event.theme || {};
  const baseBlocks = (draft && Array.isArray(draft.blocks) && draft.blocks) || snap.blocks;
  const selected = selectedBlockId ? baseBlocks.find((b) => b.id === selectedBlockId) : null;

  const systemPrompt =
    `You are the design assistant of Roomly, a Deutsche Telekom event guide. You restyle ONE event's mobile participant site ` +
    `(a phone web app) from the organizer's request. The site is a list of LIVE blocks (schedule, announcements, rooms...) — ` +
    `you may restyle them, reorder, hide/show them and edit their existing text fields, but you never change a live block's kind ` +
    `or invent data (times, rooms, Wi-Fi codes). For anything NEW (a photo, banner, gallery, quote, promo, illustration...) add a FREE ` +
    `SECTION: a block of your own HTML. Free sections are static: never put schedules or live data in them.\n` +
    `Reply ONLY with one JSON object:\n` +
    `{"summary": string (one short sentence), "changes": string[] (2-6 short bullets),` +
    ` "designTokens"?: {"--token": "value" | ""}, "designFont"?: string (Google Fonts family or "" to reset),` +
    ` "customCss"?: string (the COMPLETE event CSS — it replaces the previous one; keep rules you still need),` +
    ` "coverImageQuery"?: string (short English photo search, e.g. "green tree frog", for the event header background; "none" removes it),` +
    ` "mode"?: "light"|"dark",` +
    ` "blocks"?: [{"id": string, "enabled"?: boolean, "position"?: number, "title"?: {"en"?,"sk"?,"de"?}, "content"?: {"en"?: {field: text}, "sk"?: {...}, "de"?: {...}}}],` +
    ` "addSections"?: [{"position"?: number, "title": {"en","sk","de"}, "html": string}], "removeBlocks"?: string[] (ids of free sections only)}\n` +
    `FREE SECTION HTML: one self-contained <section> for a ~360px wide phone, inline style attributes only (no <style>, no classes ` +
    `needed), colours via the tokens, e.g. style="background:var(--dt-bg-card);color:var(--dt-text);border-radius:var(--dt-radius-lg);padding:16px". ` +
    `Allowed tags: section, div, p, span, h2-h4, strong, em, small, br, hr, ul, ol, li, a, img, figure, figcaption, blockquote. ` +
    `PHOTOS: never invent image URLs — write src="photo:<short English search, e.g. green tree frog on a leaf>" (or url('photo:...') ` +
    `in a style) and the server inserts a real openly licensed photo. Images: style="width:100%;height:auto;display:block;border-radius:12px". ` +
    `LANGUAGE: write "summary", "changes" and any new section text in the SAME language as the REQUEST (English request → English). ` +
    `To change an existing free section, send its full new HTML in blocks[].content.en.html. ` +
    `"position" of a new section = index it should take (0 = top); without it, the section goes right after the picked block or at the end.\n` +
    `Design tokens you may set (CSS custom properties, defaults in brackets):\n` +
    Object.entries(DESIGN_TOKENS).map(([k, v]) => `  ${k}: ${v}`).join('\n') +
    `\nCSS hooks (selectors are scoped to this event automatically): .ev-site (the whole site), header (top bar), nav (bottom tab bar), ` +
    `main, .ev-blocks (the Home list), .ev-block (any block), .ev-block-<kind> (e.g. .ev-block-faq), [data-block-id="<id>"] (one block), ` +
    `.dt-hero (event header card), .dt-card (cards), h1, h3, button.\n` +
    `IMPORTANT: blocks and cards are drawn with INLINE styles that read the tokens (e.g. background: var(--dt-bg-card)), so a plain ` +
    `background/color rule on them does NOT win. To restyle a block or an area, set token variables on its selector instead, e.g. ` +
    `[data-block-id="blk-faq"] { --dt-bg-card: #fff3c4; --dt-bg-input: #ffe9a8; --dt-border: #e8c76a; --dt-text: #2b2107; --dt-text-secondary: #4a3a12; --dt-magenta-light: #7a3e00; } ` +
    `(re-set EVERY text and accent token that would lose contrast on the new background) ` +
    `or .ev-block-speakers { --dt-radius-lg: 28px; }. Use !important only when no token fits.\n` +
    `Rules: prefer tokens over CSS; keep text readable (contrast >= 4.5:1); keep it mobile-first; never use position:fixed, ` +
    `@import or external URLs in CSS (photos only via coverImageQuery); "position" means the new index in the list (0 = top). ` +
    (selected
      ? `The organizer PICKED block "${selected.id}" (${selected.kind}): change only this block — its title/text` +
        `${selected.kind === 'custom' ? ' or its HTML' : ''}, or CSS targeting [data-block-id="${selected.id}"] — or add a free section right after it. Nothing else.`
      : `No block is picked: changes may apply to the whole site.`);

  const userPrompt =
    `REQUEST: ${prompt}\n\nCURRENT THEME: ${JSON.stringify({
      mode: baseTheme.mode,
      designTokens: baseTheme.designTokens || {},
      designFont: baseTheme.designFont || '',
      customCss: baseTheme.customCss || '',
      hasCoverImage: Boolean(baseTheme.coverImageUrl),
    })}\n\nEVENT: ${JSON.stringify({ title: snap.event.title, subtitle: snap.event.subtitle, audience: snap.event.audience })}` +
    `\n\nBLOCKS (top to bottom): ${JSON.stringify(summarizeBlocksForDesign(baseBlocks, lang))}`;

  const result = await callLlmJson({ systemPrompt, userPrompt });
  const out = result?.parsed;
  if (!out || typeof out !== 'object') return null;

  const applied = applyDesignProposal(baseTheme, baseBlocks, out, selectedBlockId);
  // free sections: photo:<query> → a real photo found online
  for (const blk of applied.blocks) {
    if (blk.kind !== 'custom') continue;
    for (const l of ['en', 'sk', 'de']) {
      const html = blk.content?.[l]?.html;
      if (typeof html !== 'string' || !/photo:/i.test(html)) continue;
      const { html: resolved, missing } = await resolvePhotoRefs(html);
      blk.content = { ...blk.content, [l]: { ...blk.content[l], html: resolved } };
      if (l === 'en') for (const q of missing) applied.changes.push(`No photo found for "${q}"`);
    }
  }
  if (typeof out.coverImageQuery === 'string' && out.coverImageQuery.trim()) {
    if (out.coverImageQuery.trim().toLowerCase() === 'none') delete applied.theme.coverImageUrl;
    else {
      const url = await findPhotoUrl(out.coverImageQuery);
      if (url) applied.theme.coverImageUrl = url;
      else applied.changes.push(`No photo found for "${out.coverImageQuery}"`);
    }
  }
  return {
    summary: typeof out.summary === 'string' ? out.summary.slice(0, 300) : 'Design updated',
    changes: applied.changes,
    theme: applied.theme,
    blocks: applied.blocks,
    model: result.model,
  };
}

async function answerGroundedChatWithLlm(snap, question, lang) {
  if (!question) return answerGroundedChat(snap, question, lang);
  const { apiKey, baseUrl } = getLlmConfig();
  if (!apiKey || !baseUrl) return answerGroundedChat(snap, question, lang);

  const contextData = {
    event: {
      title: snap.event.title,
      subtitle: snap.event.subtitle,
      date: snap.event.date,
      startTime: snap.event.startTime,
      endTime: snap.event.endTime,
      phase: snap.event.phase,
    },
    venue: snap.venue,
    sessions: snap.sessions.map((s) => ({
      title: s.title,
      description: s.description,
      track: s.track,
      roomId: s.roomId,
      startTime: s.startTime,
      endTime: s.endTime,
      delayMin: s.delayMin,
      status: s.status,
    })),
    announcements: snap.announcements.map((a) => ({
      message: a.message,
      severity: a.severity,
      createdAt: a.createdAt,
    })),
    blocks: snap.blocks
      .filter((b) => b.enabled)
      .map((b) => ({ kind: b.kind, title: b.title, content: b.content })),
    organizerKnowledge: db.knowledgeExtra[snap.event.id] || [],
  };

  const systemPrompt =
    `You are the Roomly event assistant. Reply ONLY with a single JSON object: {"answered": boolean, "answer": string, "source": string}. ` +
    `Use strictly and exclusively the facts inside EVENT_DATA. Never invent schedules, room directions, Wi-Fi codes, parking rules, or policies. ` +
    `Respond in language "${lang}" (sk=Slovak, en=English, de=German). If EVENT_DATA does not contain the answer, set "answered": false and "answer": "".`;

  const result = await callLlmJson({
    systemPrompt,
    userPrompt: `QUESTION: ${question}\n\nEVENT_DATA:\n${JSON.stringify(contextData)}`,
    technicianModel: snap.technician?.aiModel,
  });

  const out = result?.parsed;
  if (!out || typeof out.answered !== 'boolean') {
    return answerGroundedChat(snap, question, lang);
  }
  if (out.answered && String(out.answer || '').trim()) {
    return {
      id: `msg-${Date.now()}`,
      role: 'assistant',
      content: String(out.answer).trim(),
      sources: [{ kind: 'block', label: String(out.source || `Perun LLM · ${result.model}`) }],
      createdAt: new Date().toISOString(),
    };
  }
  return {
    id: `msg-${Date.now()}`,
    role: 'assistant',
    content:
      lang === 'sk'
        ? 'Túto informáciu zatiaľ nemám v overených údajoch podujatia. Mám vašu otázku poslať organizátorom?'
        : lang === 'de'
        ? 'Dazu habe ich noch keine verifizierte Information in den Event-Daten. Soll ich Ihre Frage an die Organisatoren senden?'
        : "I don't have this information yet in the verified event data. Shall I send your question to the organizers?",
    sources: [],
    needsEscalation: true,
    escalationQuestion: question,
    createdAt: new Date().toISOString(),
  };
}

function toLocalized(val, fallback = '') {
  if (val && typeof val === 'object') {
    const base = String(val.en || val.sk || val.de || fallback || '').trim();
    return {
      en: String(val.en || base),
      sk: String(val.sk || base),
      de: String(val.de || base),
    };
  }
  const str = String(val ?? fallback ?? '').trim();
  return { en: str, sk: str, de: str };
}

/** Without an LLM: keyword plans. Says what it will do, or asks when it did not understand. */
const FALLBACK_SUGGESTIONS = [
  'Lunch is 10 minutes late, tell everyone',
  'Add Wi-Fi & parking block at the top',
  'Add a Q&A session',
  "What's missing before I publish?",
];

function wrapFallbackCopilot(snap, prompt) {
  const plan = buildCopilotPlan(snap, prompt);
  if (plan.operations.length === 0) {
    const greeting = /^(hi|hello|hey|ahoj|hallo|servus)\b/i.test(prompt.trim());
    return {
      mode: 'clarify',
      assistantMessage:
        (greeting ? 'Hi! ' : `I am not sure what to change for "${prompt.trim()}". `) +
        'Without the AI model I understand these requests: delay a session, add the Wi-Fi & parking block, add a Q&A session, or check what is missing before publishing. Pick one or write it in your own words.',
      quickReplies: FALLBACK_SUGGESTIONS,
    };
  }
  if (plan.operations.length === 1 && plan.operations[0].op === 'checklist') {
    return { mode: 'answer', assistantMessage: plan.operations[0].summary, quickReplies: FALLBACK_SUGGESTIONS.slice(0, 3) };
  }
  const steps = plan.operations.map((op) => `• ${op.summary}`).join('\n');
  return {
    mode: 'plan',
    assistantMessage: `Here is what I will do in ${snap.event.title.en}:\n${steps}\nCheck the preview and press Apply, or tell me what to change.`,
    quickReplies: [],
    changeSet: plan,
  };
}

async function buildCopilotPlanWithLlm(snap, prompt, lang = 'en', history = []) {
  const { apiKey, baseUrl } = getLlmConfig();
  if (!prompt.trim() || !apiKey || !baseUrl) {
    return wrapFallbackCopilot(snap, prompt);
  }

  const contextData = {
    activeEvent: {
      id: snap.event.id,
      title: snap.event.title,
      subtitle: snap.event.subtitle,
      audience: snap.event.audience,
      type: snap.event.type,
      date: snap.event.date,
      startTime: snap.event.startTime,
      endTime: snap.event.endTime,
      languages: snap.event.languages,
      phase: snap.event.phase,
      readinessPct: snap.event.readinessPct,
    },
    venue: {
      name: snap.venue.name,
      city: snap.venue.city,
      wifiSsid: snap.venue.wifiSsid,
      rooms: snap.venue.rooms.map((r) => ({ id: r.id, name: r.name, building: r.building, floor: r.floor })),
    },
    speakers: snap.speakers.map((sp) => ({ id: sp.id, name: sp.name, role: sp.role, company: sp.company })),
    sessions: snap.sessions.map((s) => ({
      id: s.id,
      title: s.title,
      roomId: s.roomId,
      speakerIds: s.speakerIds,
      startTime: s.startTime,
      endTime: s.endTime,
      status: s.status,
    })),
    blocks: snap.blocks.map((b) => ({
      kind: b.kind,
      enabled: b.enabled,
      position: b.position,
      title: b.title,
    })),
    materials: snap.materials.map((m) => ({ id: m.id, title: m.title, sessionId: m.sessionId, locked: m.locked })),
    openQuestionsCount: snap.questions.filter((q) => q.status === 'new').length,
  };

  const allowedOps = new Set([
    'create_event_draft',
    'update_event',
    'add_block',
    'update_block',
    'toggle_block',
    'add_session',
    'update_session',
    'delete_session',
    'delay_session',
    'upsert_room',
    'upsert_speaker',
    'delete_speaker',
    'add_material',
    'announce',
    'checklist',
  ]);

  const systemPrompt =
    `You are Roomly Studio Architect — an interactive event website builder & operations copilot for Deutsche Telekom.\n` +
    `You can BOTH create brand-new event sites from scratch AND edit the currently active event site, blocks, agenda, rooms, speakers, materials, or announcements.\n` +
    `Respond in the same language as the organizer's latest message (or UI language "${lang}") with STRICT JSON only:\n` +
    `{\n` +
    `  "mode": "clarify" | "plan",\n` +
    `  "assistantMessage": string,\n` +
    `  "quickReplies": string[],\n` +
    `  "explanation": string,\n` +
    `  "operations": Array<{"op": string, "summary": string, "payload": object}>\n` +
    `}\n\n` +
    `CONVERSATION RULES:\n` +
    `1. Use "mode": "clarify" whenever the organizer gives an initial broad request (especially creating a new event or multi-part site redesign) where key choices are missing or ambiguous (e.g. external vs internal Entra ID, date/venue/rooms, languages SK/EN/DE, or optional blocks like food/travel/teams_judging, OR whether they want A vs B).\n` +
    `2. In "clarify" mode: ask 1-3 short, friendly, focused guiding questions in "assistantMessage" and provide 2-4 crisp clickable answers in "quickReplies" (include one option like "Use smart defaults and prepare plan now"). Keep "operations": [].\n` +
    `3. Use "mode": "plan" when requirements are clear OR the organizer answered your questions OR explicitly asks for a clear action (e.g., "Lunch is 10m late", "Hide travel block", "Add speaker Jana Novak", "Use defaults").\n` +
    `4. When switching from clarify->plan OR modifying a pending plan per user feedback ("make lunch 13:00 instead"), emit ALL needed operations in "operations" so the organizer can review the Preview and click Apply.\n` +
    `5. Always include non-empty realistic content when adding "food" (lunch/coffee/dietary) or "practical_info" (wifi/parking/checkIn), pick a descriptive venueName when city is given instead of "Custom Venue", and keep languages ["sk","en","de"] unless asked otherwise.\n\n` +
    `ALLOWED OPERATIONS:\n` +
    `- "create_event_draft": {title, subtitle?, audience: "external"|"internal", type: "conference"|"hackathon"|"workshop"|"internal_townhall"|"training", expectedAttendees?, date?, startTime?, endTime?, venueName?, city?, address?, roomNames?: string[], languages?: ("sk"|"en"|"de")[], includeStarterAgenda?: boolean}\n` +
    `- "update_event": {title?: {en,sk,de}, subtitle?: {en,sk,de}, date?, startTime?, endTime?, audience?, languages?, phase?: "before"|"during"|"after", venueName?, city?, address?, wifiSsid?, wifiNote?: {en,sk,de}, parkingNote?: {en,sk,de}}\n` +
    `- "add_block" or "update_block": {kind: "hero"|"announcements"|"rooms_directions"|"practical_info"|"food"|"speakers"|"faq"|"contacts"|"sponsors"|"teams_judging"|"materials"|"custom", title?: {en,sk,de}, enabled?: boolean, position?: number, content?: {en?: object, sk?: object, de?: object}} (NOTE: for speakers, ALWAYS emit "upsert_speaker" too instead of only a block!)\n` +
    `- "toggle_block": {kind: string, enabled: boolean, position?: number}\n` +
    `- "upsert_speaker": {name: string, role?: string, company?: string, bio?: {en,sk,de}|string, sessionTitle?: string, sessionId?: string} (CRITICAL: ALWAYS use this whenever adding/updating speakers so they appear in BOTH the Agenda Speakers registry AND the Website Speakers block & sessions!)\n` +
    `- "delete_speaker": {speakerId?, name?}\n` +
    `- "add_session": {title: {en,sk,de}, description?: {en,sk,de}, track?, roomId?, roomName?, speakerNames?: string[], startTime: "HH:MM", endTime: "HH:MM"}\n` +
    `- "update_session": {sessionId?, matchTitle?, title?: {en,sk,de}, startTime?, endTime?, roomId?, roomName?, speakerNames?: string[], status?: "scheduled"|"live"|"done"|"cancelled"}\n` +
    `- "delete_session": {sessionId?, matchTitle?}\n` +
    `- "delay_session": {sessionId: string, deltaMin: number}\n` +
    `- "upsert_room": {name: string, building?, floor?, directions?: {en,sk,de}}\n` +
    `- "add_material": {title: {en,sk,de}, kind?: "slides"|"photo"|"recording"|"guide", url?, sessionTitle?, sessionId?, locked?: boolean}\n` +
    `- "announce": {severity: "info"|"warning"|"urgent", audience: "all"|"internal"|"external", message: {en,sk,de}}\n` +
    `- "checklist": {}\n` +
    `Note: if a ChangeSet starts with "create_event_draft", subsequent operations in the SAME ChangeSet automatically apply to that newly created event!`;

  const recentHistory = Array.isArray(history)
    ? history
        .slice(-10)
        .map((m) => `${m.role === 'assistant' ? 'ASSISTANT' : 'ORGANIZER'}: ${m.content}`)
        .join('\n')
    : '';

  const userPrompt =
    (recentHistory ? `CONVERSATION_HISTORY:\n${recentHistory}\n\n` : '') +
    `LATEST_ORGANIZER_MESSAGE: ${prompt}\n\nCURRENT_ACTIVE_EVENT:\n${JSON.stringify(contextData)}`;

  const result = await callLlmJson({
    systemPrompt,
    userPrompt,
    technicianModel: snap.technician?.aiModel,
  });

  const out = result?.parsed;
  if (!out || typeof out.assistantMessage !== 'string') {
    return wrapFallbackCopilot(snap, prompt);
  }

  const validOps = Array.isArray(out.operations)
    ? out.operations.filter((op) => op && allowedOps.has(op.op) && op.summary && op.payload)
    : [];

  if (out.mode === 'clarify' || validOps.length === 0) {
    return {
      mode: 'clarify',
      assistantMessage: out.assistantMessage.trim(),
      quickReplies: Array.isArray(out.quickReplies)
        ? out.quickReplies.map((x) => String(x)).filter(Boolean).slice(0, 4)
        : [],
    };
  }

  return {
    mode: 'plan',
    assistantMessage: out.assistantMessage.trim(),
    quickReplies: Array.isArray(out.quickReplies)
      ? out.quickReplies.map((x) => String(x)).filter(Boolean).slice(0, 3)
      : [],
    changeSet: {
      id: `cs-${Date.now()}`,
      prompt,
      explanation: String(
        out.explanation || out.assistantMessage || `Prepared ${validOps.length} change(s) via ${result.model}.`
      ),
      operations: validOps,
      status: 'pending',
    },
  };
}

function buildTemplateBlocksForApi({ eventId, audience, type, expectedAttendees, venue }) {
  const uid = () => `${eventId}-${Math.random().toString(36).slice(2, 7)}`;
  const blocks = [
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
          badge: audience === 'internal' ? 'DEUTSCHE TELEKOM · INTERNAL EVENT' : 'DEUTSCHE TELEKOM · EXTERNAL EVENT',
          highlight: `${expectedAttendees} Attendees · ${venue.city}`,
        },
        sk: {
          badge: audience === 'internal' ? 'DEUTSCHE TELEKOM · INTERNÉ PODUJATIE' : 'DEUTSCHE TELEKOM · EXTERNÉ PODUJATIE',
          highlight: `${expectedAttendees} účastníkov · ${venue.city}`,
        },
        de: {
          badge: audience === 'internal' ? 'DEUTSCHE TELEKOM · INTERNES EVENT' : 'DEUTSCHE TELEKOM · EXTERNES EVENT',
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
          en: { items: [{ q: 'Do I need to download an app?', a: 'No, everything works right in your browser.' }] },
          sk: { items: [{ q: 'Musím si sťahovať aplikáciu?', a: 'Nie, všetko funguje priamo v prehliadači.' }] },
          de: { items: [{ q: 'Muss ich eine App herunterladen?', a: 'Nein, alles läuft direkt im Browser.' }] },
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

  return blocks.map((b, i) => ({ ...b, position: i }));
}

function buildStarterSessionsForApi(eventId, venue) {
  const mainRoomId = venue.rooms[0]?.id || 'room-main';
  return [
    {
      id: `sess-${eventId}-1`,
      eventId,
      title: { en: 'Welcome & Opening', sk: 'Privítanie a otvorenie', de: 'Begrüßung & Eröffnung' },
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
      title: { en: 'Main Workshop / Working Session', sk: 'Hlavný workshop / pracovný blok', de: 'Hauptworkshop / Arbeitssession' },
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

function createEventSnapshotFromBody(body, actor = 'Event Admin') {
  const id = `evt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const titleText = String(body.title || 'New Event').trim();
  const audience = body.audience === 'internal' ? 'internal' : 'external';
  const expectedAttendees = Number(body.expectedAttendees || 80);
  const customRoomNames = Array.isArray(body.customVenue?.roomNames)
    ? body.customVenue.roomNames
    : Array.isArray(body.roomNames)
    ? body.roomNames
    : [];
  const venue =
    body.venueId === 'custom' || body.customVenue || body.venueName || customRoomNames.length > 0
      ? {
          id: `venue-${id}`,
          name:
            body.customVenue?.name ||
            body.venueName ||
            (body.customVenue?.city || body.city ? `${body.customVenue?.city || body.city} Event Venue` : 'Event Venue'),
          address: body.customVenue?.address || body.address || 'TBD',
          city: body.customVenue?.city || body.city || 'Košice',
          isCompanyVenue: false,
          wifiSsid: 'Event-Guest',
          rooms: (customRoomNames.length > 0 ? customRoomNames : ['Main Room']).map((name, idx) => ({
            id: `room-${id}-${idx + 1}`,
            venueId: `venue-${id}`,
            name: String(name).trim(),
            building: body.customVenue?.name || body.venueName || 'Main',
            floor: 'Ground Floor',
            directions: {
              en: `Follow signage to ${String(name).trim()}.`,
              sk: `Sledujte značenie k miestnosti ${String(name).trim()}.`,
              de: `Folgen Sie der Beschilderung zu ${String(name).trim()}.`,
            },
          })),
        }
      : COMPANY_VENUES.find((v) => v.id === body.venueId) || COMPANY_VENUES[0];

  const subtitleText =
    String(body.subtitle || '').trim() ||
    `${audience === 'internal' ? 'Internal Event' : 'External Event'} · ${venue.name}`;

  const type = body.type || 'workshop';
  const includeStarterAgenda = body.includeStarterAgenda !== false;

  return {
    event: {
      id,
      slug: `${titleText.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${id.slice(-4)}`,
      title: toLocalized(body.title, titleText),
      subtitle: toLocalized(body.subtitle, subtitleText),
      audience,
      type,
      expectedAttendees,
      internationalGuests: audience === 'external' ? 10 : 0,
      date: body.date || '2027-06-04',
      endDate: body.endDate || undefined,
      startTime: body.startTime || '09:00',
      endTime: body.endTime || '17:00',
      phase: 'before',
      published: false,
      readinessPct: includeStarterAgenda ? 65 : 45,
      languages: Array.isArray(body.languages) && body.languages.length > 0 ? body.languages : ['sk', 'en', 'de'],
      accessCode: Math.random().toString(36).substring(2, 8).toUpperCase(),
      venueId: venue.id,
      theme: {
        mode: audience === 'external' ? 'dark' : 'light',
        primaryColor: body.primaryColor || '#e20074',
        accentGlow: audience === 'external',
        logoText: body.logoText || titleText,
        logoImageUrl: body.logoImageUrl || undefined,
        coverImageUrl: body.coverImageUrl || undefined,
      },
      owners: [actor],
    },
    venue,
    speakers: [],
    sessions: includeStarterAgenda ? buildStarterSessionsForApi(id, venue) : [],
    announcements: [],
    blocks: buildTemplateBlocksForApi({
      eventId: id,
      audience,
      type,
      expectedAttendees,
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
      aiModel: 'deepseek-v4.1-flash',
      dailyAiTokenLimit: 150000,
      webhookUrl: '',
      n8nSyncEnabled: false,
      dataRetentionDays: 90,
    },
    auditLog: [
      {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        eventId: id,
        actor,
        role: 'admin',
        action: `Created ${audience} event "${titleText}"`,
        timestamp: new Date().toISOString(),
        undoable: false,
      },
    ],
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    });
    return res.end();
  }

  const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = reqUrl.pathname;

  try {
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { status: 'ok', service: 'eventscape-dev-api', events: db.events.length });
    }

    if (req.method === 'GET' && pathname === '/api/events') {
      return sendJson(res, 200, db.events);
    }

    if (req.method === 'POST' && pathname === '/api/events') {
      const body = await readBody(req);
      const snap = createEventSnapshotFromBody(body, 'Event Admin');
      db.events.push(snap);
      persistDb(db);
      return sendJson(res, 201, snap);
    }

    // SSE Stream
    const streamMatch = pathname.match(/^\/api\/events\/([^/]+)\/stream$/);
    if (req.method === 'GET' && streamMatch) {
      const eventId = streamMatch[1];
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });
      if (!sseClients.has(eventId)) sseClients.set(eventId, new Set());
      sseClients.get(eventId).add(res);
      res.write(`data: ${JSON.stringify({ type: 'snapshot', eventId, timestamp: new Date().toISOString() })}\n\n`);
      const timer = setInterval(() => {
        res.write(': keepalive\n\n');
      }, 20000);
      req.on('close', () => {
        clearInterval(timer);
        sseClients.get(eventId)?.delete(res);
      });
      return;
    }

    // Single event endpoints
    const eventMatch = pathname.match(/^\/api\/events\/([^/]+)$/);
    if (eventMatch) {
      const eventId = eventMatch[1];
      const idx = db.events.findIndex((e) => e.event.id === eventId);
      if (idx < 0) return sendJson(res, 404, { error: 'Event not found' });
      const snap = db.events[idx];
      if (req.method === 'GET') return sendJson(res, 200, snap);
      if (req.method === 'PATCH') {
        const body = await readBody(req);
        if (body.venuePatch) {
          snap.venue = { ...snap.venue, ...body.venuePatch };
          delete body.venuePatch;
        }
        snap.event = {
          ...snap.event,
          ...body,
          theme: body.theme ? { ...snap.event.theme, ...body.theme } : snap.event.theme,
        };
        persistDb(db);
        emitSse(eventId, 'event_updated');
        return sendJson(res, 200, snap);
      }
      if (req.method === 'DELETE') {
        if (db.events.length <= 1) {
          return sendJson(res, 400, { error: 'Cannot delete the last remaining event' });
        }
        db.events.splice(idx, 1);
        persistDb(db);
        return sendJson(res, 200, { deleted: eventId });
      }
    }

    const dupMatch = pathname.match(/^\/api\/events\/([^/]+)\/duplicate$/);
    if (req.method === 'POST' && dupMatch) {
      const src = db.events.find((e) => e.event.id === dupMatch[1]);
      if (!src) return sendJson(res, 404, { error: 'Event not found' });
      const newId = `evt-${Date.now()}`;
      const cloned = structuredClone(src);
      const baseTitle = cloned.event.title.en || 'Event';
      cloned.event = {
        ...cloned.event,
        id: newId,
        slug: `${cloned.event.slug}-copy-${newId.slice(-4)}`,
        title: {
          en: `${baseTitle} (Copy)`,
          sk: `${cloned.event.title.sk || baseTitle} (Kópia)`,
          de: `${cloned.event.title.de || baseTitle} (Kopie)`,
        },
        phase: 'before',
        published: false,
        accessCode: Math.random().toString(36).substring(2, 8).toUpperCase(),
      };
      cloned.blocks = cloned.blocks.map((b, i) => ({ ...b, id: `blk-${newId}-${i}`, eventId: newId }));
      cloned.sessions = cloned.sessions.map((s, i) => ({
        ...s,
        id: `sess-${newId}-${i}`,
        eventId: newId,
        status: 'scheduled',
        delayMin: 0,
        originalStartTime: undefined,
        originalEndTime: undefined,
      }));
      cloned.announcements = [];
      cloned.attendees = [];
      cloned.questions = [];
      cloned.feedback = [];
      cloned.materials = [];
      cloned.technician = { ...cloned.technician, eventId: newId };
      cloned.auditLog = [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          eventId: newId,
          actor: 'Event Admin',
          role: 'admin',
          action: `Duplicated template from "${baseTitle}"`,
          timestamp: new Date().toISOString(),
          undoable: false,
        },
      ];
      db.events.push(cloned);
      persistDb(db);
      return sendJson(res, 201, cloned);
    }

    const spkMatch = pathname.match(/^\/api\/events\/([^/]+)\/speakers$/);
    if (req.method === 'POST' && spkMatch) {
      const snap = db.events.find((e) => e.event.id === spkMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const body = await readBody(req);
      const name = String(body.name || 'Speaker').trim();
      const initials = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'SP';
      const existingIdx = body.id ? snap.speakers.findIndex((sp) => sp.id === body.id) : -1;
      const spk = {
        id: body.id || `spk-${Date.now()}`,
        name,
        role: body.role || 'Speaker',
        company: body.company || 'Deutsche Telekom',
        avatarInitials: initials,
        bio: body.bio || { en: '', sk: '', de: '' },
      };
      if (existingIdx >= 0) snap.speakers[existingIdx] = spk;
      else snap.speakers.push(spk);
      persistDb(db);
      emitSse(snap.event.id, 'event_updated');
      return sendJson(res, 200, snap);
    }

    const spkDelMatch = pathname.match(/^\/api\/events\/([^/]+)\/speakers\/([^/]+)$/);
    if (req.method === 'DELETE' && spkDelMatch) {
      const snap = db.events.find((e) => e.event.id === spkDelMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      snap.speakers = snap.speakers.filter((sp) => sp.id !== spkDelMatch[2]);
      snap.sessions = snap.sessions.map((s) => ({
        ...s,
        speakerIds: (s.speakerIds || []).filter((id) => id !== spkDelMatch[2]),
      }));
      persistDb(db);
      emitSse(snap.event.id, 'event_updated');
      return sendJson(res, 200, snap);
    }

    const roomMatch = pathname.match(/^\/api\/events\/([^/]+)\/rooms$/);
    if (req.method === 'POST' && roomMatch) {
      const snap = db.events.find((e) => e.event.id === roomMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const body = await readBody(req);
      const existingIdx = body.id ? snap.venue.rooms.findIndex((r) => r.id === body.id) : -1;
      const room = {
        id: body.id || `room-${Date.now()}`,
        venueId: snap.venue.id,
        name: body.name || 'New Room',
        building: body.building || snap.venue.name,
        floor: body.floor || 'Ground Floor',
        capacity: body.capacity ? Number(body.capacity) : undefined,
        directions: body.directions || { en: '', sk: '', de: '' },
      };
      if (existingIdx >= 0) snap.venue.rooms[existingIdx] = room;
      else snap.venue.rooms.push(room);
      persistDb(db);
      emitSse(snap.event.id, 'event_updated');
      return sendJson(res, 200, snap);
    }

    // Site Builder AI: returns a design proposal for the event; Studio previews it and saves on Apply.
    const designAiMatch = pathname.match(/^\/api\/events\/([^/]+)\/design\/ai$/);
    if (req.method === 'POST' && designAiMatch) {
      const snap = db.events.find((e) => e.event.id === designAiMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const body = await readBody(req);
      const prompt = String(body.prompt || '').trim().slice(0, 2000);
      if (!prompt) return sendJson(res, 400, { error: 'Write what to change' });
      const { apiKey, baseUrl } = getLlmConfig();
      if (!apiKey || !baseUrl) {
        return sendJson(res, 503, { error: 'The AI model is not connected (set AI_API_KEY and AI_BASE_URL in .env)' });
      }
      const proposal = await designEventWithLlm(snap, {
        prompt,
        selectedBlockId: typeof body.selectedBlockId === 'string' ? body.selectedBlockId : '',
        draft: body.draft && typeof body.draft === 'object' ? body.draft : null,
        lang: ['en', 'sk', 'de'].includes(body.lang) ? body.lang : 'en',
      });
      if (!proposal) return sendJson(res, 502, { error: 'The AI did not return a usable design. Try rephrasing.' });
      return sendJson(res, 200, proposal);
    }

    const blocksMatch = pathname.match(/^\/api\/events\/([^/]+)\/blocks$/);
    if (blocksMatch) {
      const snap = db.events.find((e) => e.event.id === blocksMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      if (req.method === 'GET') return sendJson(res, 200, snap.blocks);
      if (req.method === 'PUT') {
        const body = await readBody(req);
        snap.blocks = withoutRemovedBlocks(body.blocks || snap.blocks);
        persistDb(db);
        emitSse(snap.event.id, 'blocks_updated');
        return sendJson(res, 200, snap);
      }
    }

    const delayMatch = pathname.match(/^\/api\/events\/([^/]+)\/live\/delay$/);
    if (req.method === 'POST' && delayMatch) {
      const snap = db.events.find((e) => e.event.id === delayMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const body = await readBody(req);
      db.undoStack[snap.event.id] = structuredClone(snap.sessions);

      const targetIdx = snap.sessions.findIndex((s) => s.id === body.sessionId);
      if (targetIdx >= 0) {
        const targetStart = snap.sessions[targetIdx].startTime;
        const d = Number(body.deltaMin || 0);
        snap.sessions = snap.sessions.map((s, idx) => {
          const shouldShift = idx === targetIdx || (body.shiftFollowing && s.startTime >= targetStart);
          if (!shouldShift) return s;
          return {
            ...s,
            originalStartTime: s.originalStartTime ?? s.startTime,
            originalEndTime: s.originalEndTime ?? s.endTime,
            startTime: d ? addMinutes(s.startTime, d) : s.startTime,
            endTime: d ? addMinutes(s.endTime, d) : s.endTime,
            delayMin: s.delayMin + d,
            status: idx === targetIdx && body.status ? body.status : s.status,
            roomId: idx === targetIdx && body.roomId ? body.roomId : s.roomId,
          };
        });
        if (body.status === 'done') {
          snap.materials = snap.materials.map((m) =>
            m.sessionId === body.sessionId ? { ...m, locked: false } : m
          );
        }
        snap.auditLog.unshift({
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          eventId: snap.event.id,
          actor: 'Live Admin',
          role: 'admin',
          action: `Live update on session ${body.sessionId} (${d ? `+${d}m` : body.status || body.roomId})`,
          timestamp: new Date().toISOString(),
          undoable: true,
        });
      }
      persistDb(db);
      emitSse(snap.event.id, 'session_updated');
      return sendJson(res, 200, snap);
    }

    const undoMatch = pathname.match(/^\/api\/events\/([^/]+)\/live\/undo$/);
    if (req.method === 'POST' && undoMatch) {
      const snap = db.events.find((e) => e.event.id === undoMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const prev = db.undoStack[snap.event.id];
      if (prev) {
        snap.sessions = prev;
        delete db.undoStack[snap.event.id];
        persistDb(db);
        emitSse(snap.event.id, 'session_updated');
      }
      return sendJson(res, 200, snap);
    }

    const annMatch = pathname.match(/^\/api\/events\/([^/]+)\/announcements$/);
    if (req.method === 'POST' && annMatch) {
      const snap = db.events.find((e) => e.event.id === annMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const body = await readBody(req);
      const ann = {
        id: `ann-${Date.now()}`,
        eventId: snap.event.id,
        message: body.message,
        audience: body.audience || 'all',
        severity: body.severity || 'info',
        author: body.author || 'Event Admin',
        createdAt: new Date().toISOString(),
      };
      snap.announcements.unshift(ann);
      persistDb(db);
      emitSse(snap.event.id, 'announcement_added', ann);
      return sendJson(res, 200, snap);
    }

    const annDelMatch = pathname.match(/^\/api\/events\/([^/]+)\/announcements\/([^/]+)$/);
    if (req.method === 'DELETE' && annDelMatch) {
      const snap = db.events.find((e) => e.event.id === annDelMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      snap.announcements = snap.announcements.filter((a) => a.id !== annDelMatch[2]);
      persistDb(db);
      emitSse(snap.event.id, 'event_updated');
      return sendJson(res, 200, snap);
    }

    const sessMatch = pathname.match(/^\/api\/events\/([^/]+)\/sessions$/);
    if (req.method === 'POST' && sessMatch) {
      const snap = db.events.find((e) => e.event.id === sessMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const body = await readBody(req);
      const existingIdx = body.id ? snap.sessions.findIndex((s) => s.id === body.id) : -1;
      if (existingIdx >= 0) {
        snap.sessions[existingIdx] = {
          ...snap.sessions[existingIdx],
          ...body,
          title: body.title || snap.sessions[existingIdx].title,
          description: body.description || snap.sessions[existingIdx].description,
        };
      } else {
        const sess = {
          id: body.id || `sess-${Date.now()}`,
          eventId: snap.event.id,
          title: body.title || { en: 'Untitled Session', sk: 'Sekcia', de: 'Session' },
          description: body.description || { en: '', sk: '', de: '' },
          track: body.track || 'General',
          roomId: body.roomId || snap.venue.rooms[0]?.id || 'room-aurel',
          speakerIds: body.speakerIds || [],
          startTime: body.startTime || '15:00',
          endTime: body.endTime || '16:00',
          delayMin: 0,
          status: body.status || 'scheduled',
          teamsUrl: body.teamsUrl || '',
          materials: [],
        };
        snap.sessions.push(sess);
      }
      persistDb(db);
      emitSse(snap.event.id, 'session_updated');
      return sendJson(res, 200, snap);
    }

    const sessDelMatch = pathname.match(/^\/api\/events\/([^/]+)\/sessions\/([^/]+)$/);
    if (req.method === 'DELETE' && sessDelMatch) {
      const snap = db.events.find((e) => e.event.id === sessDelMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      snap.sessions = snap.sessions.filter((s) => s.id !== sessDelMatch[2]);
      persistDb(db);
      emitSse(snap.event.id, 'session_updated');
      return sendJson(res, 200, snap);
    }

    const sessImportMatch = pathname.match(/^\/api\/events\/([^/]+)\/sessions\/import$/);
    if (req.method === 'POST' && sessImportMatch) {
      const snap = db.events.find((e) => e.event.id === sessImportMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const body = await readBody(req);
      const lines = String(body.rawText || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      for (const line of lines) {
        const cols = line.split(/\t|\||;/).map((c) => c.trim());
        const twoTimeCols =
          cols.length >= 3 &&
          /^\d{1,2}:\d{2}$/.test(cols[0]) &&
          /^\d{1,2}:\d{2}$/.test(cols[1]);
        if (twoTimeCols || (cols.length >= 2 && /\d{1,2}:\d{2}/.test(cols[0]))) {
          const [start, end] = twoTimeCols
            ? [cols[0].padStart(5, '0'), cols[1].padStart(5, '0')]
            : cols[0].split(/[-–]/).map((t) => t.trim().padStart(5, '0'));
          const title = twoTimeCols ? cols[2] : cols[1];
          if (!title) continue;
          const roomName = (twoTimeCols ? cols[3] : cols[2]) || '';
          const matchedRoom = snap.venue.rooms.find((r) =>
            r.name.toLowerCase().includes(roomName.toLowerCase())
          );
          snap.sessions.push({
            id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            eventId: snap.event.id,
            title: { en: title, sk: title, de: title },
            description: { en: 'Imported from table', sk: 'Importované z tabuľky', de: 'Aus Tabelle importiert' },
            track: 'Imported',
            roomId: matchedRoom?.id || snap.venue.rooms[0]?.id || 'room-aurel',
            speakerIds: [],
            startTime: start || '15:00',
            endTime: end || addMinutes(start || '15:00', 45),
            delayMin: 0,
            status: 'scheduled',
            materials: [],
          });
        }
      }
      persistDb(db);
      emitSse(snap.event.id, 'session_updated');
      return sendJson(res, 200, snap);
    }

    if (req.method === 'POST' && pathname === '/api/ai/chat') {
      const body = await readBody(req);
      const snap = db.events.find((e) => e.event.id === body.eventId) || db.events[0];
      const qText = String(body.question || '').trim();
      if (qText) {
        if (!Array.isArray(snap.topAiQueries)) snap.topAiQueries = [];
        const existingQ = snap.topAiQueries.find(
          (item) => item.query.toLowerCase() === qText.toLowerCase()
        );
        if (existingQ) existingQ.count += 1;
        else snap.topAiQueries.unshift({ query: qText, count: 1 });
        snap.topAiQueries.sort((a, b) => b.count - a.count);
        persistDb(db);
        emitSse(snap.event.id, 'insights_updated');
      }
      return sendJson(res, 200, await answerGroundedChatWithLlm(snap, qText, body.lang || 'en'));
    }

    const qCreateMatch = pathname.match(/^\/api\/events\/([^/]+)\/questions$/);
    if (req.method === 'POST' && qCreateMatch) {
      const snap = db.events.find((e) => e.event.id === qCreateMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const body = await readBody(req);
      const qText = String(body.question || '').trim();
      if (!qText) return sendJson(res, 400, { error: 'Question cannot be empty' });
      const groupKey = qText.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28);
      const existing = snap.questions.find((q) => q.groupKey === groupKey && q.status === 'new');
      let qObj;
      if (existing) {
        existing.askCount += 1;
        qObj = existing;
      } else {
        qObj = {
          id: `q-${Date.now()}`,
          eventId: snap.event.id,
          question: qText,
          language: body.lang || 'en',
          groupKey,
          askCount: 1,
          status: 'new',
          addedToKnowledge: false,
          createdAt: new Date().toISOString(),
        };
        snap.questions.unshift(qObj);
      }
      persistDb(db);
      emitSse(snap.event.id, 'question_submitted', qObj);
      return sendJson(res, 201, qObj);
    }

    const qAnsMatch = pathname.match(/^\/api\/events\/([^/]+)\/questions\/([^/]+)\/answer$/);
    if (req.method === 'POST' && qAnsMatch) {
      const snap = db.events.find((e) => e.event.id === qAnsMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const body = await readBody(req);
      const q = snap.questions.find((item) => item.id === qAnsMatch[2]);
      if (q) {
        q.status = body.dismiss ? 'dismissed' : 'answered';
        q.answer = body.answer;
        q.answeredBy = 'Event Admin';
        q.addedToKnowledge = Boolean(body.addToKnowledge);
        q.answeredAt = new Date().toISOString();
        if (body.addToKnowledge && body.answer) {
          if (!db.knowledgeExtra[snap.event.id]) db.knowledgeExtra[snap.event.id] = [];
          db.knowledgeExtra[snap.event.id].push({
            keywords: q.question.toLowerCase().split(/\s+/),
            answer: body.answer,
          });
        }
        if (body.alsoAnnounce && body.answer) {
          snap.announcements.unshift({
            id: `ann-${Date.now()}`,
            eventId: snap.event.id,
            message: { en: body.answer, sk: body.answer, de: body.answer },
            audience: 'all',
            severity: 'info',
            author: 'Organizers Q&A',
            createdAt: new Date().toISOString(),
          });
        }
      }
      persistDb(db);
      emitSse(snap.event.id, 'question_updated');
      return sendJson(res, 200, snap);
    }

    if (req.method === 'POST' && pathname === '/api/ai/copilot') {
      const body = await readBody(req);
      const snap = db.events.find((e) => e.event.id === body.eventId) || db.events[0];
      return sendJson(
        res,
        200,
        await buildCopilotPlanWithLlm(snap, body.prompt || '', body.lang || 'en', body.history || [])
      );
    }

    if (req.method === 'POST' && pathname === '/api/ai/copilot/apply') {
      const body = await readBody(req);
      let targetSnap = db.events.find((e) => e.event.id === body.eventId) || db.events[0];
      const ops = body.changeSet?.operations || [];

      const ensureSpeaker = (spec) => {
        const name = String(spec?.name || '').trim();
        if (!name) return null;
        let sp = targetSnap.speakers.find((x) => x.name.toLowerCase() === name.toLowerCase());
        const initials = name
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0].toUpperCase())
          .join('') || 'SP';
        if (sp) {
          if (spec.role) sp.role = String(spec.role);
          if (spec.company) sp.company = String(spec.company);
          if (spec.bio) sp.bio = toLocalized(spec.bio);
        } else {
          sp = {
            id: `spk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            eventId: targetSnap.event.id,
            name,
            role: String(spec.role || 'Speaker'),
            company: String(spec.company || targetSnap.event.title?.en || 'Partner'),
            bio: toLocalized(spec.bio, ''),
            avatarInitials: initials,
          };
          targetSnap.speakers.push(sp);
        }
        // Keep a matching Speakers block present & enabled so Website + Agenda both show it
        let blk = targetSnap.blocks.find((b) => b.kind === 'speakers');
        if (!blk) {
          blk = {
            id: `blk-speakers-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            eventId: targetSnap.event.id,
            kind: 'speakers',
            position: Math.max(1, targetSnap.blocks.length - 1),
            enabled: true,
            visibleIn: ['before', 'during', 'after'],
            audience: 'all',
            title: { en: 'Speakers', sk: 'Rečníci', de: 'Speaker' },
            config: {},
            content: { en: {}, sk: {}, de: {} },
          };
          targetSnap.blocks.push(blk);
        } else {
          blk.enabled = true;
        }
        return sp;
      };

      const resolveSpeakerIds = (names) => {
        if (!Array.isArray(names)) return [];
        const ids = [];
        for (const n of names) {
          const sp = ensureSpeaker({ name: n });
          if (sp && !ids.includes(sp.id)) ids.push(sp.id);
        }
        return ids;
      };

      for (const op of ops) {
        const p = op.payload || {};
        if (op.op === 'create_event_draft') {
          const newSnap = createEventSnapshotFromBody(p, 'Admin AI Copilot');
          db.events.push(newSnap);
          targetSnap = newSnap;
        } else if (op.op === 'update_event') {
          if (p.title) targetSnap.event.title = toLocalized(p.title);
          if (p.subtitle) targetSnap.event.subtitle = toLocalized(p.subtitle);
          if (p.date) targetSnap.event.date = String(p.date);
          if (p.startTime) targetSnap.event.startTime = String(p.startTime);
          if (p.endTime) targetSnap.event.endTime = String(p.endTime);
          if (p.phase) targetSnap.event.phase = p.phase;
          if (p.audience === 'internal' || p.audience === 'external') targetSnap.event.audience = p.audience;
          if (Array.isArray(p.languages) && p.languages.length > 0) targetSnap.event.languages = p.languages;
          if (p.venueName) targetSnap.venue.name = String(p.venueName);
          if (p.city) targetSnap.venue.city = String(p.city);
          if (p.address) targetSnap.venue.address = String(p.address);
          if (p.wifiSsid) targetSnap.venue.wifiSsid = String(p.wifiSsid);
          if (p.wifiNote) targetSnap.venue.wifiNote = toLocalized(p.wifiNote);
          if (p.parkingNote) targetSnap.venue.parkingNote = toLocalized(p.parkingNote);
          if (p.wifiSsid || p.wifiNote || p.parkingNote) {
            const pBlk = targetSnap.blocks.find((b) => b.kind === 'practical_info');
            if (pBlk) {
              const wifiText =
                p.wifiNote
                  ? toLocalized(p.wifiNote)
                  : p.wifiSsid
                  ? toLocalized(`Network: ${p.wifiSsid}`)
                  : null;
              const parkText = p.parkingNote ? toLocalized(p.parkingNote) : null;
              for (const l of ['en', 'sk', 'de']) {
                pBlk.content[l] = {
                  ...(pBlk.content?.[l] || {}),
                  ...(wifiText ? { wifi: wifiText[l] } : {}),
                  ...(parkText ? { parking: parkText[l] } : {}),
                };
              }
            }
          }
        } else if (op.op === 'delay_session') {
          const s = targetSnap.sessions.find((x) => x.id === p.sessionId);
          const d = Number(p.deltaMin || 10);
          if (s) {
            s.originalStartTime = s.originalStartTime ?? s.startTime;
            s.originalEndTime = s.originalEndTime ?? s.endTime;
            s.startTime = addMinutes(s.startTime, d);
            s.endTime = addMinutes(s.endTime, d);
            s.delayMin += d;
          }
        } else if (op.op === 'announce') {
          targetSnap.announcements.unshift({
            id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            eventId: targetSnap.event.id,
            message: toLocalized(p.message),
            audience: p.audience || 'all',
            severity: p.severity || 'warning',
            author: 'Admin Copilot',
            createdAt: new Date().toISOString(),
          });
        } else if (op.op === 'add_block' || op.op === 'update_block' || op.op === 'toggle_block') {
          if (REMOVED_BLOCK_KINDS.has(p.kind)) continue;
          let blk = targetSnap.blocks.find((b) => b.kind === p.kind);
          if (!blk && p.kind && op.op !== 'toggle_block') {
            blk = {
              id: `blk-${p.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              eventId: targetSnap.event.id,
              kind: p.kind,
              position: typeof p.position === 'number' ? p.position : targetSnap.blocks.length,
              enabled: p.enabled !== false,
              visibleIn: ['before', 'during', 'after'],
              audience: 'all',
              title: toLocalized(p.title, String(p.kind)),
              config: {},
              content: { en: {}, sk: {}, de: {} },
            };
            targetSnap.blocks.push(blk);
          }
          if (blk) {
            if (typeof p.enabled === 'boolean') blk.enabled = p.enabled;
            else if (op.op === 'add_block') blk.enabled = true;
            if (typeof p.position === 'number') blk.position = p.position;
            else if (op.op === 'add_block' && typeof p.position === 'undefined') blk.position = 1;
            if (p.title) blk.title = toLocalized(p.title);
            if (p.content && typeof p.content === 'object') {
              blk.content = {
                en: { ...(blk.content?.en || {}), ...(p.content.en || {}) },
                sk: { ...(blk.content?.sk || {}), ...(p.content.sk || {}) },
                de: { ...(blk.content?.de || {}), ...(p.content.de || {}) },
              };
            }
            if (
              blk.kind === 'food' &&
              !blk.content?.en?.lunch &&
              !blk.content?.en?.coffee &&
              !blk.content?.en?.dietary
            ) {
              blk.content = {
                en: { lunch: 'Catering & lunch buffet on site.', coffee: 'Coffee & refreshments throughout the day.' },
                sk: { lunch: 'Obed a catering priamo na mieste.', coffee: 'Káva a občerstvenie počas celého dňa.' },
                de: { lunch: 'Mittagessen und Catering vor Ort.', coffee: 'Kaffee und Erfrischungen den ganzen Tag.' },
              };
            }
            if (p.content && typeof p.content === 'object') {
              // Keep venue Wi-Fi & Parking synced when Practical Info block is updated
              if (blk.kind === 'practical_info') {
                const wifiEn = p.content.en?.wifi || p.content.sk?.wifi || p.content.de?.wifi;
                const parkEn = p.content.en?.parking || p.content.sk?.parking || p.content.de?.parking;
                if (wifiEn) {
                  targetSnap.venue.wifiNote = toLocalized({
                    en: p.content.en?.wifi,
                    sk: p.content.sk?.wifi,
                    de: p.content.de?.wifi,
                  }, String(wifiEn));
                  if (!targetSnap.venue.wifiSsid || targetSnap.venue.wifiSsid === 'Event-Guest') {
                    const ssidMatch = String(wifiEn).match(/([A-Za-z0-9][A-Za-z0-9._-]{2,24})/);
                    if (ssidMatch) targetSnap.venue.wifiSsid = ssidMatch[1];
                  }
                }
                if (parkEn) {
                  targetSnap.venue.parkingNote = toLocalized({
                    en: p.content.en?.parking,
                    sk: p.content.sk?.parking,
                    de: p.content.de?.parking,
                  }, String(parkEn));
                }
              }
              // Sync block-embedded speaker items into real Speakers list too
              if (blk.kind === 'speakers') {
                const rawList = p.content.en?.items || p.content.en?.speakers || p.content.sk?.items;
                if (Array.isArray(rawList)) {
                  for (const item of rawList) {
                    if (item && typeof item === 'object' && item.name) ensureSpeaker(item);
                    else if (typeof item === 'string') ensureSpeaker({ name: item });
                  }
                }
              }
            }
          }
        } else if (op.op === 'upsert_speaker') {
          const sp = ensureSpeaker(p);
          if (sp && (p.sessionId || p.sessionTitle)) {
            const targetSess =
              targetSnap.sessions.find((s) => s.id === p.sessionId) ||
              targetSnap.sessions.find(
                (s) =>
                  p.sessionTitle &&
                  s.title.en.toLowerCase().includes(String(p.sessionTitle).toLowerCase())
              );
            if (targetSess && !targetSess.speakerIds.includes(sp.id)) {
              targetSess.speakerIds.push(sp.id);
            }
          }
        } else if (op.op === 'delete_speaker') {
          const removedIds = new Set(
            targetSnap.speakers
              .filter(
                (sp) =>
                  sp.id === p.speakerId ||
                  (p.name && sp.name.toLowerCase() === String(p.name).toLowerCase())
              )
              .map((sp) => sp.id)
          );
          targetSnap.speakers = targetSnap.speakers.filter((sp) => !removedIds.has(sp.id));
          targetSnap.sessions = targetSnap.sessions.map((s) => ({
            ...s,
            speakerIds: s.speakerIds.filter((id) => !removedIds.has(id)),
          }));
        } else if (op.op === 'upsert_room') {
          const existing = targetSnap.venue.rooms.find(
            (r) => r.name.toLowerCase() === String(p.name || '').toLowerCase()
          );
          if (existing) {
            if (p.building) existing.building = String(p.building);
            if (p.floor) existing.floor = String(p.floor);
            if (p.directions) existing.directions = toLocalized(p.directions);
          } else if (p.name) {
            targetSnap.venue.rooms.push({
              id: `room-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              venueId: targetSnap.venue.id,
              name: String(p.name),
              building: String(p.building || targetSnap.venue.name || 'Main'),
              floor: String(p.floor || 'Ground Floor'),
              directions: toLocalized(p.directions, `Follow signage to ${p.name}.`),
            });
          }
        } else if (op.op === 'add_session') {
          const byName = p.roomName
            ? targetSnap.venue.rooms.find((r) =>
                r.name.toLowerCase().includes(String(p.roomName).toLowerCase())
              )
            : undefined;
          targetSnap.sessions.push({
            id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            eventId: targetSnap.event.id,
            title: toLocalized(p.title, 'New Session'),
            description: toLocalized(p.description, 'Added via Copilot'),
            track: p.track || 'Main',
            roomId: p.roomId || byName?.id || targetSnap.venue.rooms[0]?.id,
            speakerIds: resolveSpeakerIds(p.speakerNames),
            startTime: p.startTime || '15:15',
            endTime: p.endTime || '16:00',
            delayMin: 0,
            status: 'scheduled',
            materials: [],
          });
        } else if (op.op === 'update_session') {
          const s =
            targetSnap.sessions.find((x) => x.id === p.sessionId) ||
            targetSnap.sessions.find(
              (x) =>
                p.matchTitle &&
                x.title.en.toLowerCase().includes(String(p.matchTitle).toLowerCase())
            );
          if (s) {
            if (p.title) s.title = toLocalized(p.title);
            if (p.startTime) s.startTime = String(p.startTime);
            if (p.endTime) s.endTime = String(p.endTime);
            if (p.status) s.status = p.status;
            if (p.roomId) s.roomId = p.roomId;
            else if (p.roomName) {
              const rm = targetSnap.venue.rooms.find((r) =>
                r.name.toLowerCase().includes(String(p.roomName).toLowerCase())
              );
              if (rm) s.roomId = rm.id;
            }
            if (Array.isArray(p.speakerNames)) {
              const linked = resolveSpeakerIds(p.speakerNames);
              s.speakerIds = Array.from(new Set([...s.speakerIds, ...linked]));
            }
          }
        } else if (op.op === 'delete_session') {
          targetSnap.sessions = targetSnap.sessions.filter(
            (x) =>
              x.id !== p.sessionId &&
              !(
                p.matchTitle &&
                x.title.en.toLowerCase().includes(String(p.matchTitle).toLowerCase())
              )
          );
        } else if (op.op === 'add_material') {
          const sess =
            targetSnap.sessions.find((s) => s.id === p.sessionId) ||
            targetSnap.sessions.find(
              (s) =>
                p.sessionTitle &&
                s.title.en.toLowerCase().includes(String(p.sessionTitle).toLowerCase())
            );
          targetSnap.materials.push({
            id: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            eventId: targetSnap.event.id,
            sessionId: sess?.id,
            kind: p.kind || 'slides',
            title: toLocalized(p.title, 'Presentation'),
            description: toLocalized(p.description, ''),
            url: p.url || '#material',
            locked: Boolean(p.locked),
            uploadedAt: new Date().toISOString(),
          });
        }
      }
      // Recalculate readiness percentage after updates
      let readiness = 20;
      if (targetSnap.venue.rooms.length > 0) readiness += 20;
      if (targetSnap.sessions.length > 0) readiness += 20;
      if (targetSnap.blocks.some((b) => b.enabled)) readiness += 20;
      if (targetSnap.event.published) readiness += 20;
      targetSnap.event.readinessPct = Math.min(100, readiness);

      targetSnap.auditLog.unshift({
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        eventId: targetSnap.event.id,
        actor: 'Admin AI Copilot',
        role: 'admin',
        action: `Applied copilot change set (${ops.length} ops)`,
        timestamp: new Date().toISOString(),
        undoable: false,
      });
      persistDb(db);
      emitSse(targetSnap.event.id, 'session_updated');
      emitSse(targetSnap.event.id, 'blocks_updated');
      return sendJson(res, 200, targetSnap);
    }

    const importPrevMatch = pathname.match(/^\/api\/import\/sources\/([^/]+)\/preview$/);
    if (req.method === 'POST' && importPrevMatch) {
      const snap = db.events.find((e) => e.event.id === importPrevMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const body = await readBody(req);
      const lines = String(body.csvText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const map = body.fieldMap || { nameIdx: 0, emailIdx: 1, langIdx: 2, companyIdx: 3, dietIdx: 4 };
      const seen = new Set();
      const rows = lines
        .filter((l, i) => !(i === 0 && l.toLowerCase().includes('email')))
        .map((line) => {
          const cols = line.split(/[,;\t]/).map((c) => c.trim());
          const name = cols[map.nameIdx] || '';
          const email = cols[map.emailIdx] || '';
          const lang = (cols[map.langIdx] || 'en').toLowerCase();
          const company = cols[map.companyIdx] || '';
          const diet = cols[map.dietIdx] || '';
          const cleanEmail = email.toLowerCase();
          if (!cleanEmail.includes('@')) {
            return { name, email, language: 'en', company, diet, action: 'invalid', reason: 'Invalid email' };
          }
          if (seen.has(cleanEmail)) {
            return { name, email: cleanEmail, language: lang, company, diet, action: 'duplicate', reason: 'Duplicate in file' };
          }
          seen.add(cleanEmail);
          const exists = snap.attendees.some((a) => a.email.toLowerCase() === cleanEmail);
          return {
            name: name || cleanEmail.split('@')[0],
            email: cleanEmail,
            language: ['sk', 'en', 'de'].includes(lang) ? lang : 'en',
            company: company || 'External Guest',
            diet,
            action: exists ? 'update' : 'new',
          };
        });
      return sendJson(res, 200, { rows });
    }

    const importRunMatch = pathname.match(/^\/api\/import\/sources\/([^/]+)\/run$/);
    if (req.method === 'POST' && importRunMatch) {
      const snap = db.events.find((e) => e.event.id === importRunMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const body = await readBody(req);
      for (const row of body.rows || []) {
        if (row.action === 'invalid' || row.action === 'duplicate') continue;
        const existing = snap.attendees.find((a) => a.email.toLowerCase() === row.email.toLowerCase());
        if (existing) {
          existing.name = row.name;
          existing.company = row.company;
          existing.language = row.language;
          existing.diet = row.diet;
        } else {
          snap.attendees.push({
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            eventId: snap.event.id,
            name: row.name,
            email: row.email,
            language: row.language || 'en',
            company: row.company || 'Guest',
            diet: row.diet || '',
            status: 'invited',
            source: body.source || 'csv',
            personalToken: `tok-${Math.random().toString(36).slice(2, 8)}`,
            starredSessionIds: [],
          });
        }
      }
      persistDb(db);
      return sendJson(res, 200, snap);
    }

    const fbMatch = pathname.match(/^\/api\/events\/([^/]+)\/feedback$/);
    if (req.method === 'POST' && fbMatch) {
      const snap = db.events.find((e) => e.event.id === fbMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const body = await readBody(req);
      snap.feedback.unshift({
        id: `fb-${Date.now()}`,
        eventId: snap.event.id,
        rating: body.rating || 5,
        comment: body.comment || '',
        createdAt: new Date().toISOString(),
      });
      persistDb(db);
      emitSse(snap.event.id, 'insights_updated');
      return sendJson(res, 200, snap);
    }

    const techMatch = pathname.match(/^\/api\/events\/([^/]+)\/technician$/);
    if (req.method === 'PATCH' && techMatch) {
      const snap = db.events.find((e) => e.event.id === techMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const body = await readBody(req);
      snap.technician = { ...snap.technician, ...body };
      persistDb(db);
      return sendJson(res, 200, snap);
    }

    const matMatch = pathname.match(/^\/api\/events\/([^/]+)\/materials$/);
    if (req.method === 'POST' && matMatch) {
      const snap = db.events.find((e) => e.event.id === matMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      const body = await readBody(req);
      const item = {
        id: `mat-${Date.now()}`,
        eventId: snap.event.id,
        sessionId: body.sessionId || undefined,
        kind: body.kind || 'slides',
        title: body.title || { en: 'Presentation', sk: 'Prezentácia', de: 'Präsentation' },
        description: body.description || { en: '', sk: '', de: '' },
        url: body.url || '#material',
        locked: Boolean(body.locked),
        uploadedAt: new Date().toISOString(),
      };
      snap.materials.unshift(item);
      persistDb(db);
      emitSse(snap.event.id, 'event_updated');
      return sendJson(res, 200, snap);
    }

    const matUnlockAllMatch = pathname.match(/^\/api\/events\/([^/]+)\/materials\/unlock-all$/);
    if (req.method === 'POST' && matUnlockAllMatch) {
      const snap = db.events.find((e) => e.event.id === matUnlockAllMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      snap.materials = snap.materials.map((m) => ({ ...m, locked: false }));
      persistDb(db);
      emitSse(snap.event.id, 'event_updated');
      return sendJson(res, 200, snap);
    }

    const matItemMatch = pathname.match(/^\/api\/events\/([^/]+)\/materials\/([^/]+)$/);
    if (matItemMatch) {
      const snap = db.events.find((e) => e.event.id === matItemMatch[1]);
      if (!snap) return sendJson(res, 404, { error: 'Event not found' });
      if (req.method === 'PATCH') {
        const body = await readBody(req);
        snap.materials = snap.materials.map((m) =>
          m.id === matItemMatch[2] ? { ...m, locked: Boolean(body.locked) } : m
        );
        persistDb(db);
        emitSse(snap.event.id, 'event_updated');
        return sendJson(res, 200, snap);
      }
      if (req.method === 'DELETE') {
        snap.materials = snap.materials.filter((m) => m.id !== matItemMatch[2]);
        persistDb(db);
        emitSse(snap.event.id, 'event_updated');
        return sendJson(res, 200, snap);
      }
    }

    return sendJson(res, 404, { error: 'Not found', path: pathname });
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || 'Internal error' });
  }
});

server.listen(PORT, () => {
  const { apiKey, baseUrl, model } = getLlmConfig();
  console.log(`[Roomly dev-api] listening on http://localhost:${PORT}`);
  if (apiKey && baseUrl) {
    console.log(`[Roomly dev-api] External LLM enabled (${baseUrl}${model ? `, model: ${model}` : ''})`);
  } else if (apiKey && !baseUrl) {
    console.log('[Roomly dev-api] LLM_API_KEY found, set LLM_BASE_URL in .env to enable Perun LLM (grounded fallback active)');
  } else {
    console.log('[Roomly dev-api] Grounded fallback AI active (add LLM_API_KEY & LLM_BASE_URL in .env to connect Perun LLM)');
  }
});
