package com.roomly.app.announcement.dto;

import com.roomly.app.announcement.enums.AnnouncementAudience;
import com.roomly.app.announcement.enums.AnnouncementPriority;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public record UpdateAnnouncementRequest(
        @Size(max = 200) @Pattern(regexp = "(?s).*\\S.*", message = "must not be blank") String title,
        @Size(max = 10000) @Pattern(regexp = "(?s).*\\S.*", message = "must not be blank") String body,
        AnnouncementAudience audience,
        AnnouncementPriority priority,
        Instant publishAt
) {
}
