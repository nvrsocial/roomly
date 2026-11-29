package com.telekom.eventscape.admin;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/events/{eventId}/technician")
public class TechnicianController {
    @GetMapping
    public Map<String, Object> status(@PathVariable String eventId) {
        return Map.of(
                "eventId", eventId,
                "aiProvider", "anthropic",
                "n8nSyncEnabled", false
        );
    }
}
