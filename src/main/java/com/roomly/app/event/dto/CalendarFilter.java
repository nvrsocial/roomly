package com.roomly.app.event.dto;

import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.event.enums.EventStatus;
import java.time.Instant;
import org.springframework.format.annotation.DateTimeFormat;

public record CalendarFilter(
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
        EventCategory category,
        EventStatus status,
        String query
) {
}
