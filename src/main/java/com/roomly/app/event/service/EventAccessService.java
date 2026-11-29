package com.roomly.app.event.service;

import com.roomly.app.common.exception.EventNotFoundException;
import com.roomly.app.common.exception.InvalidEventRequestException;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventStatus;
import java.time.Instant;
import org.springframework.stereotype.Service;

@Service
public class EventAccessService {

    public void requireVisibleToUsers(Event event) {
        if (event.getStatus() == EventStatus.DRAFT) {
            throw new EventNotFoundException("Event not found: " + event.getId());
        }
    }

    public void requireEditable(Event event) {
        if (event.getStatus().isTerminal()) {
            throw new InvalidEventRequestException(
                    "Event in status " + event.getStatus() + " can no longer be edited");
        }
    }

    public void requireTransition(Event event, EventStatus target) {
        if (!event.getStatus().canTransitionTo(target)) {
            throw new InvalidEventRequestException(
                    "Cannot change event status from " + event.getStatus() + " to " + target);
        }
    }

    public void requireValidPeriod(Instant startsAt, Instant endsAt) {
        if (!endsAt.isAfter(startsAt)) {
            throw new InvalidEventRequestException("endsAt must be after startsAt");
        }
    }
}
