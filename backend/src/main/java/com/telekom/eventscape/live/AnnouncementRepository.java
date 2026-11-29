package com.telekom.eventscape.live;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AnnouncementRepository extends JpaRepository<AnnouncementEntity, String> {
    List<AnnouncementEntity> findByEventIdOrderByCreatedAtDesc(String eventId);
}
