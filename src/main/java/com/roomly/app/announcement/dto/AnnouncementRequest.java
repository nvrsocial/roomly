package com.roomly.app.announcement.dto;

import com.roomly.app.announcement.enums.AnnouncementAudience;
import com.roomly.app.announcement.enums.AnnouncementPriority;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public record AnnouncementRequest(
        @NotBlank @Size(max = 200) String title,
        @NotBlank @Size(max = 10000) String body,
        AnnouncementAudience audience,
        AnnouncementPriority priority,
        Instant publishAt
) {
}
