package com.roomly.app.event.dto;

import com.roomly.app.event.enums.EventStatus;
import jakarta.validation.constraints.NotNull;

public record ChangeEventStatusRequest(
        @NotNull EventStatus status
) {
}
