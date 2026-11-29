package com.roomly.app.inbox.dto;

import com.roomly.app.event.enums.EventCategory;
import java.util.Map;

public record UnreadCountResponse(
        long total,
        Map<EventCategory, Long> byCategory
) {
}
