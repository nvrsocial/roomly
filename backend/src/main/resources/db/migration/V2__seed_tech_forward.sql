-- Seed TECH FORWARD 2027 (Slide 2 challenge example) + Company Venues
INSERT INTO venues (id, name, address, city, is_company_venue, wifi_ssid, wifi_note, parking_note)
VALUES (
    'venue-bct',
    'Business Center Telecom (BCT1 & BCT2)',
    'Moldavská cesta 8/A, 040 11 Košice',
    'Košice',
    TRUE,
    'DT-Guest-5G',
    '{"en":"Connect to DT-Guest-5G. Code: TELEKOM2027","sk":"Pripojte sa na DT-Guest-5G. Heslo: TELEKOM2027","de":"DT-Guest-5G. Passwort: TELEKOM2027"}'::jsonb,
    '{"en":"Garage BCT1 level -1","sk":"Garáž BCT1 podlažie -1","de":"Tiefgarage BCT1 Ebene -1"}'::jsonb
) ON CONFLICT (id) DO NOTHING;

INSERT INTO rooms (id, venue_id, name, building, floor, capacity, directions) VALUES
('room-aurel', 'venue-bct', 'BCT1 Aurel', 'BCT1', 'Ground Floor', 220, '{"en":"Enter BCT1 lobby, turn right past reception.","sk":"Vstúpte do haly BCT1, za recepciou doprava.","de":"Haupteingang BCT1, nach Empfang rechts."}'::jsonb),
('room-congress', 'venue-bct', 'Congress Hall', 'BCT1', '1st Floor', 110, '{"en":"1st floor via central elevator, turn left.","sk":"1. poschodie výťahom, potom doľava.","de":"1. OG per Aufzug, dann links."}'::jsonb),
('room-g031', 'venue-bct', 'G.0.31', 'BCT1', 'Ground Floor (Wing G)', 65, '{"en":"Walk past coffee bar to Wing G, second door left.","sk":"Okolo kávového baru ku krídlu G, druhé dvere vľavo.","de":"An Kaffeebar vorbei zu Flügel G, zweite Tür links."}'::jsonb),
('room-canteen', 'venue-bct', 'BCT2 Canteen Platz', 'BCT2', 'Ground Floor', 250, '{"en":"Cross courtyard from BCT1 to BCT2.","sk":"Prejdite cez nádvorie do BCT2.","de":"Über Innenhof Richtung BCT2."}'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO events (id, slug, title, subtitle, audience, event_type, expected_attendees, international_guests, event_date, start_time, end_time, phase, published, readiness_pct, languages, access_code, venue_id, owners)
VALUES (
    'evt-tech-forward',
    'tech-forward-2027',
    '{"en":"TECH FORWARD 2027","sk":"TECH FORWARD 2027","de":"TECH FORWARD 2027"}'::jsonb,
    '{"en":"Beyond the Agenda — Reimagine the Digital Event Experience","sk":"Za hranicami programu","de":"Beyond the Agenda"}'::jsonb,
    'external',
    'conference',
    200,
    30,
    '2027-05-12',
    '09:00',
    '17:30',
    'during',
    TRUE,
    92,
    ARRAY['sk','en','de'],
    'TF2027',
    'venue-bct',
    ARRAY['Alexandra Kostelnikova','Robert Ondejka']
) ON CONFLICT (id) DO NOTHING;

INSERT INTO sessions (id, event_id, title, description, track, room_id, start_time, end_time, delay_min, status) VALUES
('sess-main', 'evt-tech-forward', '{"en":"Main program","sk":"Hlavný program","de":"Hauptprogramm"}'::jsonb, '{"en":"Opening keynotes","sk":"Úvodné prednášky","de":"Eröffnung"}'::jsonb, 'Main Stage', 'room-aurel', '09:00', '11:00', 0, 'done'),
('sess-b1', 'evt-tech-forward', '{"en":"Breakout room session 1","sk":"Paralelná sekcia 1","de":"Breakout-Session 1"}'::jsonb, '{"en":"Grounded AI Copilots","sk":"Spoľahliví AI asistenti","de":"Verlässliche KI-Copilots"}'::jsonb, 'AI & Cloud', 'room-congress', '11:00', '12:00', 0, 'live'),
('sess-b2', 'evt-tech-forward', '{"en":"Breakout room session 2","sk":"Paralelná sekcia 2","de":"Breakout-Session 2"}'::jsonb, '{"en":"Reusable Event Blocks","sk":"Znovupoužiteľné bloky","de":"Wiederverwendbare Event-Blöcke"}'::jsonb, 'Product & UX', 'room-g031', '11:00', '12:00', 0, 'live'),
('sess-lunch', 'evt-tech-forward', '{"en":"Lunch break","sk":"Obedná prestávka","de":"Mittagspause"}'::jsonb, '{"en":"Hot buffet & dietary options","sk":"Teplý bufet","de":"Warmes Buffet"}'::jsonb, 'Catering', 'room-canteen', '12:00', '13:00', 0, 'scheduled')
ON CONFLICT (id) DO NOTHING;
