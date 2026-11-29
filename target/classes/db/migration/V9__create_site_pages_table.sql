-- Pages made in the web builder (web-builder/). One optional page per event.
CREATE TABLE site_pages
(
    id           UUID PRIMARY KEY      DEFAULT gen_random_uuid(),
    event_id     BIGINT REFERENCES events (id) ON DELETE CASCADE,
    title        VARCHAR(200) NOT NULL,
    project_data JSONB        NOT NULL, -- GrapesJS project (lossless editor restore)
    html         TEXT         NOT NULL, -- page markup
    css          TEXT         NOT NULL, -- page styles
    document     TEXT         NOT NULL, -- full standalone HTML document served on /sites/{id}
    published    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by   BIGINT REFERENCES users (id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX ux_site_pages_event_id ON site_pages (event_id) WHERE event_id IS NOT NULL;
CREATE INDEX idx_site_pages_created_by ON site_pages (created_by);
