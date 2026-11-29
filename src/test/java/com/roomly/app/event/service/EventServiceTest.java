package com.roomly.app.event.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.roomly.app.common.exception.EventNotFoundException;
import com.roomly.app.common.exception.InvalidEventRequestException;
import com.roomly.app.event.component.EventMapper;
import com.roomly.app.event.dto.ChangeEventStatusRequest;
import com.roomly.app.event.dto.EventRequest;
import com.roomly.app.event.dto.EventResponse;
import com.roomly.app.event.dto.UpdateEventRequest;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.event.enums.EventStatus;
import com.roomly.app.event.repository.EventRepository;
import com.roomly.app.support.TestEntities;
import com.roomly.app.user.enums.UserRole;
import com.roomly.app.user.service.UserService;
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class EventServiceTest {

    @Mock
    private EventRepository eventRepository;

    @Mock
    private UserService userService;

    private EventService eventService;
    private AdminEventService adminEventService;

    @BeforeEach
    void setUp() {
        EventMapper mapper = new EventMapper();
        EventAccessService access = new EventAccessService();
        eventService = new EventService(eventRepository, mapper, access);
        adminEventService = new AdminEventService(eventRepository, mapper, access, eventService, userService);
    }

    @Test
    void usersCannotSeeDraftEvents() {
        when(eventRepository.findById(1L))
                .thenReturn(Optional.of(TestEntities.event(1L, EventCategory.INTERNAL, EventStatus.DRAFT)));

        assertThatThrownBy(() -> eventService.getById(1L)).isInstanceOf(EventNotFoundException.class);
    }

    @Test
    void usersSeePublishedEvents() {
        when(eventRepository.findById(1L))
                .thenReturn(Optional.of(TestEntities.event(1L, EventCategory.EXTERNAL, EventStatus.PUBLISHED)));

        EventResponse response = eventService.getById(1L);

        assertThat(response.category()).isEqualTo(EventCategory.EXTERNAL);
        assertThat(response.status()).isEqualTo(EventStatus.PUBLISHED);
    }

    @Test
    void missingEventIsNotFound() {
        when(eventRepository.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> eventService.getById(99L))
                .isInstanceOf(EventNotFoundException.class)
                .hasMessageContaining("99");
    }

    @Test
    void createRejectsEndBeforeStart() {
        EventRequest request = new EventRequest("Retro", null, EventCategory.INTERNAL, null,
                Instant.parse("2030-01-10T12:00:00Z"), Instant.parse("2030-01-10T10:00:00Z"), null);

        assertThatThrownBy(() -> adminEventService.create(request, "admin@x.com"))
                .isInstanceOf(InvalidEventRequestException.class);
        verifyNoInteractions(eventRepository, userService);
    }

    @Test
    void createStartsAsDraftAndRecordsOrganizer() {
        when(userService.getByEmail("admin@x.com")).thenReturn(TestEntities.user(7L, "admin@x.com", UserRole.ADMIN));
        when(eventRepository.saveAndFlush(any(Event.class))).thenAnswer(invocation -> invocation.getArgument(0));
        EventRequest request = new EventRequest("  Retro  ", "desc", EventCategory.INTERNAL, "Room 1",
                Instant.parse("2030-01-10T10:00:00Z"), Instant.parse("2030-01-10T12:00:00Z"), 20);

        EventResponse response = adminEventService.create(request, "admin@x.com");

        assertThat(response.title()).isEqualTo("Retro");
        assertThat(response.status()).isEqualTo(EventStatus.DRAFT);
        assertThat(response.organizerId()).isEqualTo(7L);
        assertThat(response.organizerName()).isEqualTo("Test User");
    }

    @Test
    void publishingDraftIsAllowed() {
        Event event = TestEntities.event(1L, EventCategory.INTERNAL, EventStatus.DRAFT);
        when(eventRepository.findById(1L)).thenReturn(Optional.of(event));
        when(eventRepository.saveAndFlush(event)).thenReturn(event);

        EventResponse response = adminEventService.changeStatus(1L, new ChangeEventStatusRequest(EventStatus.PUBLISHED));

        assertThat(response.status()).isEqualTo(EventStatus.PUBLISHED);
    }

    @Test
    void invalidStatusTransitionIsRejected() {
        Event event = TestEntities.event(1L, EventCategory.INTERNAL, EventStatus.PUBLISHED);
        when(eventRepository.findById(1L)).thenReturn(Optional.of(event));

        assertThatThrownBy(() -> adminEventService.changeStatus(1L, new ChangeEventStatusRequest(EventStatus.DRAFT)))
                .isInstanceOf(InvalidEventRequestException.class)
                .hasMessageContaining("PUBLISHED to DRAFT");
    }

    @Test
    void cancelledEventCannotBeEdited() {
        Event event = TestEntities.event(1L, EventCategory.INTERNAL, EventStatus.CANCELLED);
        when(eventRepository.findById(1L)).thenReturn(Optional.of(event));

        assertThatThrownBy(() -> adminEventService.update(1L, update("New title", null)))
                .isInstanceOf(InvalidEventRequestException.class);
    }

    @Test
    void updateValidatesNewEndAgainstExistingStart() {
        Event event = TestEntities.event(1L, EventCategory.INTERNAL, EventStatus.PUBLISHED);
        when(eventRepository.findById(1L)).thenReturn(Optional.of(event));

        assertThatThrownBy(() -> adminEventService.update(1L, update(null, event.getStartsAt().minusSeconds(60))))
                .isInstanceOf(InvalidEventRequestException.class);
    }

    @Test
    void partialUpdateChangesOnlyGivenFields() {
        Event event = TestEntities.event(1L, EventCategory.INTERNAL, EventStatus.PUBLISHED);
        event.setLocation("Room 1");
        when(eventRepository.findById(1L)).thenReturn(Optional.of(event));
        when(eventRepository.saveAndFlush(event)).thenReturn(event);

        EventResponse response = adminEventService.update(1L, update("Renamed", null));

        assertThat(response.title()).isEqualTo("Renamed");
        assertThat(response.location()).isEqualTo("Room 1");
        verify(eventRepository).saveAndFlush(event);
    }

    @ParameterizedTest
    @CsvSource({
            "DRAFT, PUBLISHED, true",
            "DRAFT, CANCELLED, true",
            "DRAFT, FINISHED, false",
            "PUBLISHED, CANCELLED, true",
            "PUBLISHED, FINISHED, true",
            "PUBLISHED, DRAFT, false",
            "CANCELLED, PUBLISHED, false",
            "FINISHED, PUBLISHED, false"
    })
    void statusTransitions(EventStatus from, EventStatus to, boolean allowed) {
        assertThat(from.canTransitionTo(to)).isEqualTo(allowed);
    }

    private static UpdateEventRequest update(String title, Instant endsAt) {
        return new UpdateEventRequest(title, null, null, null, null, endsAt, null);
    }
}
