package com.roomly.app.participant.dto;

import com.roomly.app.participant.enums.RegistrationSource;
import com.roomly.app.participant.enums.RegistrationStatus;
import java.time.Instant;

public record ParticipantResponse(
        Long registrationId,
        Long participantId,
        Long eventId,
        String email,
        String firstName,
        String lastName,
        String phone,
        String company,
        Long userId,
        RegistrationStatus status,
        RegistrationSource source,
        Instant registeredAt
) {
}
