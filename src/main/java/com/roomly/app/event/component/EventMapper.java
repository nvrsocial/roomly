package com.roomly.app.event.component;

import com.roomly.app.event.dto.EventResponse;
import com.roomly.app.event.entity.Event;
import com.roomly.app.user.entity.User;
import org.springframework.stereotype.Component;

@Component
public class EventMapper {

    public EventResponse toResponse(Event event) {
        User organizer = event.getOrganizer();
        return new EventResponse(
                event.getId(),
                event.getTitle(),
                event.getDescription(),
                event.getCategory(),
                event.getStatus(),
                event.getLocation(),
                event.getStartsAt(),
                event.getEndsAt(),
                event.getCapacity(),
                organizer != null ? organizer.getId() : null,
                organizer != null ? organizer.getFullName() : null,
                event.getCreatedAt(),
                event.getUpdatedAt()
        );
    }
}
