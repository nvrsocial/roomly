package com.roomly.app.inbox.dto;

import com.roomly.app.event.enums.EventCategory;
import java.time.Instant;

public record MessageResponse(
        Long id,
        Long eventId,
        String eventTitle,
        EventCategory category,
        String subject,
        String body,
        Long senderId,
        String senderName,
        long recipientCount,
        long readCount,
        Instant createdAt,
        Instant updatedAt
) {
}
