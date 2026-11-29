package com.telekom.eventscape.ai;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface UnansweredQuestionRepository extends JpaRepository<UnansweredQuestionEntity, String> {
    List<UnansweredQuestionEntity> findByEventIdOrderByCreatedAtDesc(String eventId);
}
