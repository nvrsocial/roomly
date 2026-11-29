package com.roomly.app.event.dto;

import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.event.enums.EventStatus;
import java.time.Instant;

public record EventResponse(
        Long id,
        String title,
        String description,
        EventCategory category,
        EventStatus status,
        String location,
        Instant startsAt,
        Instant endsAt,
        Integer capacity,
        Long organizerId,
        String organizerName,
        Instant createdAt,
        Instant updatedAt
) {
}
