package com.telekom.eventscape.live;

import com.telekom.eventscape.event.EventController;
import com.telekom.eventscape.event.EventRepository;
import com.telekom.eventscape.session.SessionEntity;
import com.telekom.eventscape.session.SessionRepository;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/events/{eventId}")
public class LiveController {
    private static final DateTimeFormatter HHMM = DateTimeFormatter.ofPattern("HH:mm");

    private final LiveStreamRegistry streamRegistry;
    private final SessionRepository sessionRepo;
    private final AnnouncementRepository announcementRepo;
    private final EventRepository eventRepo;
    private final EventController eventController;

    public LiveController(
            LiveStreamRegistry streamRegistry,
            SessionRepository sessionRepo,
            AnnouncementRepository announcementRepo,
            EventRepository eventRepo,
            EventController eventController
    ) {
        this.streamRegistry = streamRegistry;
        this.sessionRepo = sessionRepo;
        this.announcementRepo = announcementRepo;
        this.eventRepo = eventRepo;
        this.eventController = eventController;
    }

    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(@PathVariable String eventId) {
        return streamRegistry.subscribe(eventId);
    }

    @PostMapping("/live/delay")
    public ResponseEntity<Map<String, Object>> delaySession(
            @PathVariable String eventId,
            @RequestBody Map<String, Object> body
    ) {
        String sessionId = String.valueOf(body.get("sessionId"));
        int deltaMin = body.containsKey("deltaMin") ? ((Number) body.get("deltaMin")).intValue() : 0;
        SessionEntity session = sessionRepo.findById(sessionId).orElse(null);
        if (session == null) return ResponseEntity.notFound().build();

        if (deltaMin != 0) {
            if (session.getOriginalStartTime() == null) {
                session.setOriginalStartTime(session.getStartTime());
                session.setOriginalEndTime(session.getEndTime());
            }
            session.setStartTime(LocalTime.parse(session.getStartTime(), HHMM).plusMinutes(deltaMin).format(HHMM));
            session.setEndTime(LocalTime.parse(session.getEndTime(), HHMM).plusMinutes(deltaMin).format(HHMM));
            session.setDelayMin(session.getDelayMin() + deltaMin);
        }
        if (body.containsKey("status")) session.setStatus(String.valueOf(body.get("status")));
        if (body.containsKey("roomId")) session.setRoomId(String.valueOf(body.get("roomId")));
        sessionRepo.save(session);
        streamRegistry.broadcast(eventId, "session_updated", Map.of("sessionId", sessionId));
        return eventRepo.findById(eventId).map(e -> ResponseEntity.ok(eventController.toSnapshot(e)))
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/announcements")
    public ResponseEntity<Map<String, Object>> announce(
            @PathVariable String eventId,
            @RequestBody Map<String, Object> body
    ) {
        AnnouncementEntity ann = new AnnouncementEntity();
        ann.setId("ann-" + UUID.randomUUID().toString().substring(0, 8));
        ann.setEventId(eventId);
        @SuppressWarnings("unchecked")
        Map<String, String> msg = (Map<String, String>) body.get("message");
        ann.setMessage(msg);
        ann.setAudience(String.valueOf(body.getOrDefault("audience", "all")));
        ann.setSeverity(String.valueOf(body.getOrDefault("severity", "info")));
        ann.setAuthor(String.valueOf(body.getOrDefault("author", "Event Admin")));
        announcementRepo.save(ann);
        streamRegistry.broadcast(eventId, "announcement_added", ann);
        return eventRepo.findById(eventId).map(e -> ResponseEntity.ok(eventController.toSnapshot(e)))
                .orElse(ResponseEntity.notFound().build());
    }
}
