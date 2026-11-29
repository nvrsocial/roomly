package com.roomly.app.event.service;

import com.roomly.app.common.dto.PageResponse;
import com.roomly.app.common.exception.EventNotFoundException;
import com.roomly.app.event.component.EventMapper;
import com.roomly.app.event.dto.CalendarFilter;
import com.roomly.app.event.dto.EventResponse;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.repository.EventRepository;
import com.roomly.app.event.repository.EventSpecifications;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class EventService {

    private final EventRepository eventRepository;
    private final EventMapper eventMapper;
    private final EventAccessService eventAccessService;

    public PageResponse<EventResponse> search(CalendarFilter filter, Pageable pageable) {
        return PageResponse.from(
                eventRepository.findAll(EventSpecifications.filter(filter, false), pageable)
                        .map(eventMapper::toResponse)
        );
    }

    public EventResponse getById(Long id) {
        Event event = getEvent(id);
        eventAccessService.requireVisibleToUsers(event);
        return eventMapper.toResponse(event);
    }

    public Event getEvent(Long id) {
        return eventRepository.findById(id)
                .orElseThrow(() -> new EventNotFoundException("Event not found: " + id));
    }
}
