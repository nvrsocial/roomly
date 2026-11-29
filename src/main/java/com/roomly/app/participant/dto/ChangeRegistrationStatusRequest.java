package com.roomly.app.participant.dto;

import com.roomly.app.participant.enums.RegistrationStatus;
import jakarta.validation.constraints.NotNull;

public record ChangeRegistrationStatusRequest(
        @NotNull RegistrationStatus status
) {
}
