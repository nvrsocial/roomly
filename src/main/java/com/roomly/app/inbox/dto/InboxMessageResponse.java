package com.roomly.app.inbox.dto;

import com.roomly.app.event.enums.EventCategory;
import java.time.Instant;

public record InboxMessageResponse(
        Long id,
        Long messageId,
        EventCategory category,
        String subject,
        String body,
        Long eventId,
        String eventTitle,
        String senderName,
        boolean read,
        Instant readAt,
        Instant receivedAt
) {
}
