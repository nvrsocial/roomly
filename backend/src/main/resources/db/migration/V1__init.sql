-- EventScape Core Schema (PostgreSQL 17 + pgvector)
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE venues (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    address VARCHAR(500) NOT NULL,
    city VARCHAR(120) NOT NULL,
    is_company_venue BOOLEAN NOT NULL DEFAULT TRUE,
    wifi_ssid VARCHAR(120),
    wifi_note JSONB NOT NULL DEFAULT '{}'::jsonb,
    parking_note JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE rooms (
    id VARCHAR(64) PRIMARY KEY,
    venue_id VARCHAR(64) NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
    name VARCHAR(160) NOT NULL,
    building VARCHAR(120) NOT NULL,
    floor VARCHAR(80) NOT NULL,
    capacity INT,
    directions JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE templates (
    id VARCHAR(64) PRIMARY KEY,
    audience VARCHAR(24) NOT NULL CHECK (audience IN ('internal', 'external')),
    event_type VARCHAR(32) NOT NULL,
    blocks JSONB NOT NULL DEFAULT '[]'::jsonb,
    settings JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE events (
    id VARCHAR(64) PRIMARY KEY,
    slug VARCHAR(120) NOT NULL UNIQUE,
    title JSONB NOT NULL,
    subtitle JSONB NOT NULL DEFAULT '{}'::jsonb,
    audience VARCHAR(24) NOT NULL CHECK (audience IN ('internal', 'external')),
    event_type VARCHAR(32) NOT NULL,
    expected_attendees INT NOT NULL DEFAULT 50,
    international_guests INT NOT NULL DEFAULT 0,
    event_date DATE NOT NULL,
    start_time VARCHAR(10) NOT NULL DEFAULT '09:00',
    end_time VARCHAR(10) NOT NULL DEFAULT '17:00',
    phase VARCHAR(16) NOT NULL DEFAULT 'before' CHECK (phase IN ('before', 'during', 'after')),
    published BOOLEAN NOT NULL DEFAULT FALSE,
    readiness_pct INT NOT NULL DEFAULT 50,
    languages TEXT[] NOT NULL DEFAULT ARRAY['sk', 'en', 'de'],
    access_code VARCHAR(16) NOT NULL,
    venue_id VARCHAR(64) REFERENCES venues(id),
    template_id VARCHAR(64) REFERENCES templates(id),
    theme JSONB NOT NULL DEFAULT '{"mode":"dark","primaryColor":"#e20074","accentGlow":true}'::jsonb,
    owners TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]
);

CREATE TABLE site_blocks (
    id VARCHAR(64) PRIMARY KEY,
    event_id VARCHAR(64) NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    kind VARCHAR(40) NOT NULL,
    position INT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    visible_in TEXT[] NOT NULL DEFAULT ARRAY['before','during','after'],
    audience VARCHAR(24) NOT NULL DEFAULT 'all',
    title JSONB NOT NULL DEFAULT '{}'::jsonb,
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    content JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE speakers (
    id VARCHAR(64) PRIMARY KEY,
    event_id VARCHAR(64) NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    role VARCHAR(200) NOT NULL,
    company VARCHAR(200) NOT NULL,
    avatar_initials VARCHAR(8) NOT NULL,
    bio JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE sessions (
    id VARCHAR(64) PRIMARY KEY,
    event_id VARCHAR(64) NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    title JSONB NOT NULL,
    description JSONB NOT NULL DEFAULT '{}'::jsonb,
    track VARCHAR(120) NOT NULL DEFAULT 'General',
    room_id VARCHAR(64) REFERENCES rooms(id),
    speaker_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    start_time VARCHAR(10) NOT NULL,
    end_time VARCHAR(10) NOT NULL,
    original_start_time VARCHAR(10),
    original_end_time VARCHAR(10),
    delay_min INT NOT NULL DEFAULT 0,
    status VARCHAR(24) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'done', 'cancelled')),
    teams_url VARCHAR(500)
);

CREATE TABLE announcements (
    id VARCHAR(64) PRIMARY KEY,
    event_id VARCHAR(64) NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    message JSONB NOT NULL,
    audience VARCHAR(24) NOT NULL DEFAULT 'all',
    severity VARCHAR(16) NOT NULL DEFAULT 'info',
    author VARCHAR(160) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE attendees (
    id VARCHAR(64) PRIMARY KEY,
    event_id VARCHAR(64) NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    email VARCHAR(255) NOT NULL,
    language VARCHAR(8) NOT NULL DEFAULT 'en',
    company VARCHAR(200) NOT NULL DEFAULT '',
    diet VARCHAR(120),
    status VARCHAR(24) NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'cancelled')),
    source VARCHAR(24) NOT NULL DEFAULT 'csv',
    personal_token VARCHAR(120) NOT NULL,
    UNIQUE (event_id, email)
);

CREATE TABLE registration_sources (
    id VARCHAR(64) PRIMARY KEY,
    event_id VARCHAR(64) NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    kind VARCHAR(32) NOT NULL,
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    field_map JSONB NOT NULL DEFAULT '{}'::jsonb,
    auto_sync BOOLEAN NOT NULL DEFAULT FALSE,
    last_sync_at TIMESTAMPTZ
);

CREATE TABLE import_runs (
    id VARCHAR(64) PRIMARY KEY,
    source_id VARCHAR(64) REFERENCES registration_sources(id) ON DELETE SET NULL,
    event_id VARCHAR(64) NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    added INT NOT NULL DEFAULT 0,
    updated INT NOT NULL DEFAULT 0,
    cancelled INT NOT NULL DEFAULT 0,
    errors JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE materials (
    id VARCHAR(64) PRIMARY KEY,
    event_id VARCHAR(64) NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    session_id VARCHAR(64) REFERENCES sessions(id) ON DELETE SET NULL,
    kind VARCHAR(24) NOT NULL,
    title JSONB NOT NULL,
    description JSONB NOT NULL DEFAULT '{}'::jsonb,
    url VARCHAR(500) NOT NULL,
    locked BOOLEAN NOT NULL DEFAULT FALSE,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE knowledge_chunks (
    id VARCHAR(64) PRIMARY KEY,
    event_id VARCHAR(64) NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    source_kind VARCHAR(32) NOT NULL,
    source_id VARCHAR(64),
    lang VARCHAR(8) NOT NULL DEFAULT 'en',
    content TEXT NOT NULL,
    embedding vector(1536)
);

CREATE TABLE chat_threads (
    id VARCHAR(64) PRIMARY KEY,
    event_id VARCHAR(64) NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    attendee_id VARCHAR(64) REFERENCES attendees(id) ON DELETE SET NULL,
    lang VARCHAR(8) NOT NULL DEFAULT 'en',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE chat_messages (
    id VARCHAR(64) PRIMARY KEY,
    thread_id VARCHAR(64) NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
    role VARCHAR(24) NOT NULL,
    content TEXT NOT NULL,
    sources JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE unanswered_questions (
    id VARCHAR(64) PRIMARY KEY,
    event_id VARCHAR(64) NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    thread_id VARCHAR(64) REFERENCES chat_threads(id) ON DELETE SET NULL,
    attendee_id VARCHAR(64) REFERENCES attendees(id) ON DELETE SET NULL,
    question TEXT NOT NULL,
    lang VARCHAR(8) NOT NULL DEFAULT 'en',
    group_key VARCHAR(120) NOT NULL,
    ask_count INT NOT NULL DEFAULT 1,
    status VARCHAR(24) NOT NULL DEFAULT 'new',
    answer TEXT,
    answered_by VARCHAR(160),
    added_to_knowledge BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    answered_at TIMESTAMPTZ
);

CREATE TABLE audit_log (
    id VARCHAR(64) PRIMARY KEY,
    event_id VARCHAR(64) NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    actor VARCHAR(160) NOT NULL,
    role VARCHAR(24) NOT NULL,
    action TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    undoable BOOLEAN NOT NULL DEFAULT FALSE
);
