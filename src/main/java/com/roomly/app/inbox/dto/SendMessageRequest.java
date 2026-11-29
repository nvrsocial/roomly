package com.roomly.app.inbox.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record SendMessageRequest(
        @NotNull Long eventId,
        @NotBlank @Size(max = 200) String subject,
        @NotBlank @Size(max = 10000) String body,
        @Size(max = 1000) List<@NotNull Long> recipientIds,
        Boolean broadcast,
        Boolean toRegistered
) {
}
