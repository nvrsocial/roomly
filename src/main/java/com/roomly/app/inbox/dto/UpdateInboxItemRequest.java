package com.roomly.app.inbox.dto;

import jakarta.validation.constraints.NotNull;

public record UpdateInboxItemRequest(
        @NotNull Boolean read
) {
}
