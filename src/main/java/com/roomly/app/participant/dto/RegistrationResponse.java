package com.roomly.app.participant.dto;

import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.event.enums.EventStatus;
import com.roomly.app.participant.enums.RegistrationStatus;
import java.time.Instant;

public record RegistrationResponse(
        Long id,
        Long eventId,
        String eventTitle,
        EventCategory eventCategory,
        EventStatus eventStatus,
        Instant startsAt,
        Instant endsAt,
        RegistrationStatus status,
        Instant registeredAt
) {
}
