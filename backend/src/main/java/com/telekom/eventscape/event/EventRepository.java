package com.telekom.eventscape.event;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface EventRepository extends JpaRepository<EventEntity, String> {
    Optional<EventEntity> findBySlug(String slug);
}
