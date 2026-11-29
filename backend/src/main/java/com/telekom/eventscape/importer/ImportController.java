package com.telekom.eventscape.importer;

import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/import")
public class ImportController {
    @PostMapping("/sources/{eventId}/preview")
    public Map<String, Object> preview(@PathVariable String eventId, @RequestBody Map<String, String> body) {
        String csv = body.getOrDefault("csvText", "");
        List<Map<String, Object>> rows = new ArrayList<>();
        for (String line : csv.split("\\R")) {
            String trimmed = line.trim();
            if (trimmed.isEmpty() || trimmed.toLowerCase().contains("email")) continue;
            String[] cols = trimmed.split("[,;]");
            String name = cols.length > 0 ? cols[0].trim() : "";
            String email = cols.length > 1 ? cols[1].trim() : "";
            String lang = cols.length > 2 ? cols[2].trim() : "en";
            String company = cols.length > 3 ? cols[3].trim() : "External";
            String action = email.contains("@") ? "new" : "invalid";
            rows.add(Map.of(
                    "name", name,
                    "email", email,
                    "language", lang,
                    "company", company,
                    "action", action
            ));
        }
        return Map.of("rows", rows);
    }
}
