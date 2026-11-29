DO
$$
BEGIN
    IF '${seed_demo_data}' <> 'true' THEN
        RETURN;
    END IF;

    INSERT INTO users (email, password_hash, first_name, last_name, role)
    VALUES ('anna@roomly.local', '$2a$10$XVW7QJn8c9B.Khyq33tTuu/Y8RP3f4CgMdSlFjlzEZdXDH44IpxwK', 'Anna', 'Novak', 'USER'),
           ('peter@roomly.local', '$2a$10$XVW7QJn8c9B.Khyq33tTuu/Y8RP3f4CgMdSlFjlzEZdXDH44IpxwK', 'Peter', 'Horvath', 'USER'),
           ('maria@roomly.local', '$2a$10$XVW7QJn8c9B.Khyq33tTuu/Y8RP3f4CgMdSlFjlzEZdXDH44IpxwK', 'Maria', 'Kovac', 'USER')
    ON CONFLICT (email) DO NOTHING;

    INSERT INTO events (title, description, category, status, location, starts_at, ends_at, capacity)
    VALUES ('Demo: Team offsite', 'Internal planning day for the whole team', 'INTERNAL', 'PUBLISHED', 'Conference room A',
            date_trunc('day', now()) + interval '7 days 9 hours', date_trunc('day', now()) + interval '7 days 17 hours', 40),
           ('Demo: Tech meetup', 'Public evening meetup with talks and networking', 'EXTERNAL', 'PUBLISHED', 'Main hall',
            date_trunc('day', now()) + interval '14 days 18 hours', date_trunc('day', now()) + interval '14 days 21 hours', 120),
           ('Demo: Hackathon kickoff', 'Draft event, not visible to users yet', 'EXTERNAL', 'DRAFT', 'Lab 3',
            date_trunc('day', now()) + interval '30 days 10 hours', date_trunc('day', now()) + interval '31 days 18 hours', 80);

    INSERT INTO participants (email, first_name, last_name, company, user_id)
    SELECT u.email, u.first_name, u.last_name, 'Roomly', u.id
    FROM users u
    WHERE u.email IN ('anna@roomly.local', 'peter@roomly.local', 'maria@roomly.local')
    ON CONFLICT (email) DO NOTHING;

    INSERT INTO participants (email, first_name, last_name, company)
    VALUES ('guest@example.com', 'Guest', 'Speaker', 'Example Inc.')
    ON CONFLICT (email) DO NOTHING;

    INSERT INTO registrations (event_id, participant_id, status, source)
    SELECT e.id, p.id, 'REGISTERED', 'ADMIN'
    FROM events e
             CROSS JOIN participants p
    WHERE e.title = 'Demo: Team offsite'
      AND p.email IN ('anna@roomly.local', 'peter@roomly.local')
    ON CONFLICT DO NOTHING;

    INSERT INTO registrations (event_id, participant_id, status, source)
    SELECT e.id, p.id, 'REGISTERED', 'IMPORT'
    FROM events e
             CROSS JOIN participants p
    WHERE e.title = 'Demo: Tech meetup'
      AND p.email IN ('anna@roomly.local', 'maria@roomly.local', 'guest@example.com')
    ON CONFLICT DO NOTHING;

    INSERT INTO meal_vouchers (registration_id, meal_type, meal_date, code)
    SELECT r.id, 'LUNCH', (e.starts_at AT TIME ZONE 'UTC')::date, md5(random()::text || r.id::text)
    FROM registrations r
             JOIN events e ON e.id = r.event_id
    WHERE e.title = 'Demo: Team offsite'
    ON CONFLICT DO NOTHING;

    INSERT INTO announcements (event_id, title, body, audience, priority, publish_at, published_at)
    SELECT e.id, 'Welcome!', 'Agenda and room details will follow soon.', 'ALL', 'NORMAL', now(), now()
    FROM events e
    WHERE e.title IN ('Demo: Team offsite', 'Demo: Tech meetup');

    WITH msg AS (
        INSERT INTO messages (event_id, category, subject, body)
            SELECT e.id, e.category, 'Lunch is included', 'Show your QR voucher at the canteen.'
            FROM events e
            WHERE e.title = 'Demo: Team offsite'
            RETURNING id, event_id)
    INSERT
    INTO inbox_items (message_id, recipient_id)
    SELECT msg.id, p.user_id
    FROM msg
             JOIN registrations r ON r.event_id = msg.event_id
             JOIN participants p ON p.id = r.participant_id
    WHERE p.user_id IS NOT NULL;
END
$$;
