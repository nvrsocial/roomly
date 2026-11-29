package com.roomly.app.inbox.dto;

import com.roomly.app.event.enums.EventCategory;

public record CategoryCount(
        EventCategory category,
        Long count
) {
}
