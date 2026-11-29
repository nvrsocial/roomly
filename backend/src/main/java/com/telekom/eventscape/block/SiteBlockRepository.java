package com.telekom.eventscape.block;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SiteBlockRepository extends JpaRepository<SiteBlockEntity, String> {
    List<SiteBlockEntity> findByEventIdOrderByPositionAsc(String eventId);
}
