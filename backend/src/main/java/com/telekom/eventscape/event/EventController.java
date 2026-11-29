package com.telekom.eventscape.event;

import com.telekom.eventscape.ai.UnansweredQuestionRepository;
import com.telekom.eventscape.block.SiteBlockEntity;
import com.telekom.eventscape.block.SiteBlockRepository;
import com.telekom.eventscape.live.AnnouncementRepository;
import com.telekom.eventscape.live.LiveStreamRegistry;
import com.telekom.eventscape.session.SessionRepository;
import com.telekom.eventscape.venue.RoomRepository;
import com.telekom.eventscape.venue.VenueEntity;
import com.telekom.eventscape.venue.VenueRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api")
public class EventController {
    private final EventRepository eventRepo;
    private final VenueRepository venueRepo;
    private final RoomRepository roomRepo;
    private final SessionRepository sessionRepo;
    private final AnnouncementRepository announcementRepo;
    private final SiteBlockRepository blockRepo;
    private final UnansweredQuestionRepository questionRepo;
    private final LiveStreamRegistry streamRegistry;

    public EventController(
            EventRepository eventRepo,
            VenueRepository venueRepo,
            RoomRepository roomRepo,
            SessionRepository sessionRepo,
            AnnouncementRepository announcementRepo,
            SiteBlockRepository blockRepo,
            UnansweredQuestionRepository questionRepo,
            LiveStreamRegistry streamRegistry
    ) {
        this.eventRepo = eventRepo;
        this.venueRepo = venueRepo;
        this.roomRepo = roomRepo;
        this.sessionRepo = sessionRepo;
        this.announcementRepo = announcementRepo;
        this.blockRepo = blockRepo;
        this.questionRepo = questionRepo;
        this.streamRegistry = streamRegistry;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of("status", "ok", "service", "eventscape-spring-boot", "events", eventRepo.count());
    }

    @GetMapping("/events")
    public List<Map<String, Object>> listEvents() {
        return eventRepo.findAll().stream().map(this::toSnapshot).toList();
    }

    @GetMapping("/events/{id}")
    public ResponseEntity<Map<String, Object>> getEvent(@PathVariable String id) {
        return eventRepo.findById(id)
                .map(e -> ResponseEntity.ok(toSnapshot(e)))
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/public/e/{slug}")
    public ResponseEntity<Map<String, Object>> getPublicBySlug(@PathVariable String slug) {
        return eventRepo.findBySlug(slug)
                .map(e -> ResponseEntity.ok(toSnapshot(e)))
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/events")
    public ResponseEntity<Map<String, Object>> createEvent(@RequestBody Map<String, Object> body) {
        String title = String.valueOf(body.getOrDefault("title", "New Event"));
        String audience = String.valueOf(body.getOrDefault("audience", "internal"));
        EventEntity entity = new EventEntity();
        entity.setId("evt-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setSlug(title.toLowerCase().replaceAll("[^a-z0-9]+", "-"));
        entity.setTitle(Map.of("en", title, "sk", title, "de", title));
        entity.setSubtitle(Map.of("en", "Created in EventScape Studio", "sk", "Vytvorené v EventScape Studio", "de", "Erstellt im EventScape Studio"));
        entity.setAudience(audience);
        entity.setEventType(String.valueOf(body.getOrDefault("type", "workshop")));
        entity.setExpectedAttendees(((Number) body.getOrDefault("expectedAttendees", 50)).intValue());
        entity.setInternationalGuests("external".equals(audience) ? 10 : 0);
        entity.setEventDate(LocalDate.parse(String.valueOf(body.getOrDefault("date", "2027-06-04"))));
        entity.setStartTime("09:00");
        entity.setEndTime("17:00");
        entity.setPhase("before");
        entity.setPublished(false);
        entity.setReadinessPct(60);
        entity.setAccessCode(UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        entity.setVenueId(String.valueOf(body.getOrDefault("venueId", "venue-bct")));
        entity.setTheme(Map.of("mode", "external".equals(audience) ? "dark" : "light", "primaryColor", "#e20074", "accentGlow", "external".equals(audience)));
        eventRepo.save(entity);

        SiteBlockEntity hero = new SiteBlockEntity();
        hero.setId("blk-hero-" + entity.getId());
        hero.setEventId(entity.getId());
        hero.setKind("hero");
        hero.setPosition(0);
        hero.setEnabled(true);
        hero.setAudience("all");
        hero.setTitle(Map.of("en", "Hero", "sk", "Úvod", "de", "Hero"));
        hero.setConfig(Map.of("showCountdown", true));
        hero.setContent(Map.of("en", Map.of("badge", "DEUTSCHE TELEKOM · " + audience.toUpperCase())));
        blockRepo.save(hero);

        return ResponseEntity.status(201).body(toSnapshot(entity));
    }

    @PatchMapping("/events/{id}")
    public ResponseEntity<Map<String, Object>> patchEvent(@PathVariable String id, @RequestBody Map<String, Object> patch) {
        return eventRepo.findById(id).map(e -> {
            if (patch.containsKey("phase")) e.setPhase(String.valueOf(patch.get("phase")));
            if (patch.containsKey("published")) e.setPublished(Boolean.parseBoolean(String.valueOf(patch.get("published"))));
            eventRepo.save(e);
            streamRegistry.broadcast(id, "event_updated", Map.of("phase", e.getPhase()));
            return ResponseEntity.ok(toSnapshot(e));
        }).orElse(ResponseEntity.notFound().build());
    }

    public Map<String, Object> toSnapshot(EventEntity e) {
        VenueEntity venue = e.getVenueId() != null ? venueRepo.findById(e.getVenueId()).orElse(null) : null;
        Map<String, Object> venueMap = new LinkedHashMap<>();
        if (venue != null) {
            venueMap.put("id", venue.getId());
            venueMap.put("name", venue.getName());
            venueMap.put("address", venue.getAddress());
            venueMap.put("city", venue.getCity());
            venueMap.put("isCompanyVenue", venue.isCompanyVenue());
            venueMap.put("wifiSsid", venue.getWifiSsid());
            venueMap.put("wifiNote", venue.getWifiNote());
            venueMap.put("parkingNote", venue.getParkingNote());
            venueMap.put("rooms", roomRepo.findByVenueId(venue.getId()));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("event", e);
        out.put("venue", venueMap);
        out.put("sessions", sessionRepo.findByEventIdOrderByStartTimeAsc(e.getId()));
        out.put("announcements", announcementRepo.findByEventIdOrderByCreatedAtDesc(e.getId()));
        out.put("blocks", blockRepo.findByEventIdOrderByPositionAsc(e.getId()));
        out.put("questions", questionRepo.findByEventIdOrderByCreatedAtDesc(e.getId()));
        out.put("speakers", List.of());
        out.put("materials", List.of());
        out.put("attendees", List.of());
        out.put("feedback", List.of());
        out.put("auditLog", List.of());
        return out;
    }
}
