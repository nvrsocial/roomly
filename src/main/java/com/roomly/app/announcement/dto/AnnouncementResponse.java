package com.roomly.app.announcement.dto;

import com.roomly.app.announcement.enums.AnnouncementAudience;
import com.roomly.app.announcement.enums.AnnouncementPriority;
import java.time.Instant;

public record AnnouncementResponse(
        Long id,
        Long eventId,
        String title,
        String body,
        AnnouncementAudience audience,
        AnnouncementPriority priority,
        Instant publishAt,
        Instant publishedAt,
        boolean published,
        String authorName,
        Instant createdAt,
        Instant updatedAt
) {
}
