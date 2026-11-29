package com.telekom.eventscape.session;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SessionRepository extends JpaRepository<SessionEntity, String> {
    List<SessionEntity> findByEventIdOrderByStartTimeAsc(String eventId);
}
