package com.roomly.app.event.service;

import com.roomly.app.common.dto.PageResponse;
import com.roomly.app.event.component.EventMapper;
import com.roomly.app.event.dto.CalendarFilter;
import com.roomly.app.event.dto.ChangeEventStatusRequest;
import com.roomly.app.event.dto.EventRequest;
import com.roomly.app.event.dto.EventResponse;
import com.roomly.app.event.dto.UpdateEventRequest;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventStatus;
import com.roomly.app.event.repository.EventRepository;
import com.roomly.app.event.repository.EventSpecifications;
import com.roomly.app.user.service.UserService;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminEventService {

    private final EventRepository eventRepository;
    private final EventMapper eventMapper;
    private final EventAccessService eventAccessService;
    private final EventService eventService;
    private final UserService userService;

    public PageResponse<EventResponse> search(CalendarFilter filter, Pageable pageable) {
        return PageResponse.from(
                eventRepository.findAll(EventSpecifications.filter(filter, true), pageable)
                        .map(eventMapper::toResponse)
        );
    }

    public EventResponse getById(Long id) {
        return eventMapper.toResponse(eventService.getEvent(id));
    }

    @Transactional
    public EventResponse create(EventRequest request, String organizerEmail) {
        eventAccessService.requireValidPeriod(request.startsAt(), request.endsAt());
        Event event = new Event();
        event.setTitle(request.title().trim());
        event.setDescription(request.description());
        event.setCategory(request.category());
        event.setLocation(request.location());
        event.setStartsAt(request.startsAt());
        event.setEndsAt(request.endsAt());
        event.setCapacity(request.capacity());
        event.setStatus(EventStatus.DRAFT);
        event.setOrganizer(userService.getByEmail(organizerEmail));
        return eventMapper.toResponse(eventRepository.saveAndFlush(event));
    }

    @Transactional
    public EventResponse update(Long id, UpdateEventRequest request) {
        Event event = eventService.getEvent(id);
        eventAccessService.requireEditable(event);

        Instant startsAt = request.startsAt() != null ? request.startsAt() : event.getStartsAt();
        Instant endsAt = request.endsAt() != null ? request.endsAt() : event.getEndsAt();
        eventAccessService.requireValidPeriod(startsAt, endsAt);
        event.setStartsAt(startsAt);
        event.setEndsAt(endsAt);

        if (request.title() != null) {
            event.setTitle(request.title().trim());
        }
        if (request.description() != null) {
            event.setDescription(request.description());
        }
        if (request.category() != null) {
            event.setCategory(request.category());
        }
        if (request.location() != null) {
            event.setLocation(request.location());
        }
        if (request.capacity() != null) {
            event.setCapacity(request.capacity());
        }
        return eventMapper.toResponse(eventRepository.saveAndFlush(event));
    }

    @Transactional
    public EventResponse changeStatus(Long id, ChangeEventStatusRequest request) {
        Event event = eventService.getEvent(id);
        eventAccessService.requireTransition(event, request.status());
        event.setStatus(request.status());
        return eventMapper.toResponse(eventRepository.saveAndFlush(event));
    }

    @Transactional
    public void delete(Long id) {
        eventRepository.delete(eventService.getEvent(id));
        eventRepository.flush();
    }
}
