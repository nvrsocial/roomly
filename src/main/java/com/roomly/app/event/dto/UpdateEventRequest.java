package com.roomly.app.event.dto;

import com.roomly.app.event.enums.EventCategory;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public record UpdateEventRequest(
        @Size(max = 200) @Pattern(regexp = ".*\\S.*", message = "must not be blank") String title,
        @Size(max = 10000) String description,
        EventCategory category,
        @Size(max = 255) String location,
        Instant startsAt,
        Instant endsAt,
        @Positive Integer capacity
) {
}
