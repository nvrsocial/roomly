package com.telekom.eventscape.ai;

import com.telekom.eventscape.live.LiveStreamRegistry;
import com.telekom.eventscape.session.SessionEntity;
import com.telekom.eventscape.session.SessionRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api")
public class AiController {
    private final SessionRepository sessionRepo;
    private final UnansweredQuestionRepository questionRepo;
    private final LiveStreamRegistry streamRegistry;

    @Value("${eventscape.ai.anthropic-api-key:}")
    private String anthropicApiKey;

    public AiController(
            SessionRepository sessionRepo,
            UnansweredQuestionRepository questionRepo,
            LiveStreamRegistry streamRegistry
    ) {
        this.sessionRepo = sessionRepo;
        this.questionRepo = questionRepo;
        this.streamRegistry = streamRegistry;
    }

    @PostMapping("/ai/chat")
    public Map<String, Object> chat(@RequestBody Map<String, Object> body) {
        String eventId = String.valueOf(body.getOrDefault("eventId", "evt-tech-forward"));
        String question = String.valueOf(body.getOrDefault("question", "")).toLowerCase();
        String lang = String.valueOf(body.getOrDefault("lang", "en"));

        List<SessionEntity> sessions = sessionRepo.findByEventIdOrderByStartTimeAsc(eventId);
        if (question.contains("lunch") || question.contains("now") || question.contains("agenda") || question.contains("program")) {
            String summary = sessions.stream()
                    .map(s -> s.getStartTime() + "-" + s.getEndTime() + ": " + s.getTitle().getOrDefault(lang, s.getTitle().get("en")))
                    .reduce((a, b) -> a + "\n" + b)
                    .orElse("No sessions scheduled.");
            return Map.of(
                    "id", "msg-" + UUID.randomUUID().toString().substring(0, 8),
                    "role", "assistant",
                    "content", summary,
                    "sources", List.of(Map.of("kind", "agenda", "label", "Live Agenda (Spring Boot)")),
                    "createdAt", Instant.now().toString()
            );
        }

        // Strict grounding rule: never guess unverified event info
        return Map.of(
                "id", "msg-" + UUID.randomUUID().toString().substring(0, 8),
                "role", "assistant",
                "content", "I don't have this information yet in the verified event data. Shall I send your question to the organizers?",
                "sources", List.of(),
                "needsEscalation", true,
                "escalationQuestion", body.getOrDefault("question", ""),
                "createdAt", Instant.now().toString()
        );
    }

    @PostMapping("/events/{eventId}/questions")
    public UnansweredQuestionEntity escalate(@PathVariable String eventId, @RequestBody Map<String, String> body) {
        UnansweredQuestionEntity q = new UnansweredQuestionEntity();
        q.setId("q-" + UUID.randomUUID().toString().substring(0, 8));
        q.setEventId(eventId);
        q.setQuestion(body.getOrDefault("question", ""));
        q.setLang(body.getOrDefault("lang", "en"));
        q.setGroupKey(q.getQuestion().toLowerCase().replaceAll("[^a-z0-9]+", "-"));
        q.setAskCount(1);
        q.setStatus("new");
        q.setAddedToKnowledge(false);
        UnansweredQuestionEntity saved = questionRepo.save(q);
        streamRegistry.broadcast(eventId, "question_updated", saved);
        return saved;
    }

    @PostMapping("/ai/copilot")
    public Map<String, Object> copilot(@RequestBody Map<String, Object> body) {
        String prompt = String.valueOf(body.getOrDefault("prompt", ""));
        return Map.of(
                "id", "cs-" + UUID.randomUUID().toString().substring(0, 8),
                "prompt", prompt,
                "explanation", "Prepared preview change set (AI key configured: " + (!anthropicApiKey.isBlank()) + ")",
                "operations", List.of(),
                "status", "pending"
        );
    }
}
