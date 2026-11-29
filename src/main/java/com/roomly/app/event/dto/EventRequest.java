package com.roomly.app.event.dto;

import com.roomly.app.event.enums.EventCategory;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public record EventRequest(
        @NotBlank @Size(max = 200) String title,
        @Size(max = 10000) String description,
        @NotNull EventCategory category,
        @Size(max = 255) String location,
        @NotNull Instant startsAt,
        @NotNull Instant endsAt,
        @Positive Integer capacity
) {
}
