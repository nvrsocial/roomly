package com.roomly.app.announcement.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.roomly.app.announcement.component.AnnouncementMapper;
import com.roomly.app.announcement.component.AnnouncementPublisher;
import com.roomly.app.announcement.dto.AnnouncementRequest;
import com.roomly.app.announcement.dto.AnnouncementResponse;
import com.roomly.app.announcement.dto.UpdateAnnouncementRequest;
import com.roomly.app.announcement.entity.Announcement;
import com.roomly.app.announcement.enums.AnnouncementAudience;
import com.roomly.app.announcement.enums.AnnouncementPriority;
import com.roomly.app.announcement.repository.AnnouncementRepository;
import com.roomly.app.common.exception.BadRequestException;
import com.roomly.app.common.exception.EventNotFoundException;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.event.enums.EventStatus;
import com.roomly.app.event.service.EventAccessService;
import com.roomly.app.event.service.EventService;
import com.roomly.app.participant.service.ParticipantService;
import com.roomly.app.support.TestEntities;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.enums.UserRole;
import com.roomly.app.user.service.UserService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

@ExtendWith(MockitoExtension.class)
class AnnouncementServiceTest {

    private static final Instant NOW = Instant.parse("2030-01-10T12:00:00Z");

    @Mock
    private AnnouncementRepository announcementRepository;

    @Mock
    private AnnouncementPublisher announcementPublisher;

    @Mock
    private EventService eventService;

    @Mock
    private ParticipantService participantService;

    @Mock
    private UserService userService;

    private AnnouncementService service;
    private Event event;
    private User admin;

    @BeforeEach
    void setUp() {
        service = new AnnouncementService(announcementRepository, new AnnouncementMapper(), announcementPublisher,
                eventService, new EventAccessService(), participantService, userService,
                Clock.fixed(NOW, ZoneOffset.UTC));
        event = TestEntities.event(1L, EventCategory.EXTERNAL, EventStatus.PUBLISHED);
        admin = TestEntities.user(5L, "admin@x.com", UserRole.ADMIN);
    }

    @Test
    void announcementWithoutPublishAtIsPublishedImmediately() {
        stubCreate();

        AnnouncementResponse response = service.create(1L,
                new AnnouncementRequest("Doors open", "Welcome", null, null, null), "admin@x.com");

        assertThat(response.published()).isTrue();
        assertThat(response.publishedAt()).isEqualTo(NOW);
        assertThat(response.audience()).isEqualTo(AnnouncementAudience.ALL);
        assertThat(response.priority()).isEqualTo(AnnouncementPriority.NORMAL);
        assertThat(response.authorName()).isEqualTo("Test User");
        verify(announcementPublisher).publishAfterCommit(any(Announcement.class));
    }

    @Test
    void announcementWithFuturePublishAtIsScheduled() {
        stubCreate();
        Instant later = NOW.plus(Duration.ofHours(1));

        AnnouncementResponse response = service.create(1L,
                new AnnouncementRequest("Later", "Body", AnnouncementAudience.PARTICIPANTS,
                        AnnouncementPriority.HIGH, later), "admin@x.com");

        assertThat(response.published()).isFalse();
        assertThat(response.publishAt()).isEqualTo(later);
        verify(announcementPublisher, never()).publishAfterCommit(any());
    }

    @Test
    void pastPublishAtIsTreatedAsNow() {
        stubCreate();

        AnnouncementResponse response = service.create(1L,
                new AnnouncementRequest("Past", "Body", null, null, NOW.minusSeconds(3600)), "admin@x.com");

        assertThat(response.publishAt()).isEqualTo(NOW);
        assertThat(response.published()).isTrue();
    }

    @Test
    void publishAtOfPublishedAnnouncementCannotChange() {
        Announcement announcement = TestEntities.announcement(3L, event, AnnouncementAudience.ALL, NOW);
        announcement.setPublishedAt(NOW);
        when(announcementRepository.findWithDetailsById(3L)).thenReturn(Optional.of(announcement));

        assertThatThrownBy(() -> service.update(3L,
                new UpdateAnnouncementRequest(null, null, null, null, NOW.plusSeconds(60))))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void publishDuePublishesAndPushesEveryDueAnnouncement() {
        Announcement first = TestEntities.announcement(1L, event, AnnouncementAudience.ALL, NOW.minusSeconds(5));
        Announcement second = TestEntities.announcement(2L, event, AnnouncementAudience.PARTICIPANTS, NOW);
        when(announcementRepository.findTop100ByPublishedAtIsNullAndPublishAtLessThanEqualOrderByPublishAtAsc(NOW))
                .thenReturn(List.of(first, second));

        int published = service.publishDue();

        assertThat(published).isEqualTo(2);
        assertThat(first.getPublishedAt()).isEqualTo(NOW);
        assertThat(second.getPublishedAt()).isEqualTo(NOW);
        verify(announcementPublisher, times(2)).publishAfterCommit(any());
    }

    @Test
    void participantsSeeParticipantOnlyAnnouncements() {
        assertThat(audiencesSeenBy(true))
                .containsExactlyInAnyOrder(AnnouncementAudience.ALL, AnnouncementAudience.PARTICIPANTS);
    }

    @Test
    void nonParticipantsSeeOnlyPublicAnnouncements() {
        assertThat(audiencesSeenBy(false)).containsExactly(AnnouncementAudience.ALL);
    }

    @Test
    void announcementsOfDraftEventsAreHiddenFromUsers() {
        when(eventService.getEvent(1L)).thenReturn(TestEntities.event(1L, EventCategory.EXTERNAL, EventStatus.DRAFT));

        assertThatThrownBy(() -> service.listForUser("anna@x.com", 1L, Pageable.unpaged()))
                .isInstanceOf(EventNotFoundException.class);
    }

    @SuppressWarnings("unchecked")
    private Collection<AnnouncementAudience> audiencesSeenBy(boolean participant) {
        User user = TestEntities.user(9L, "anna@x.com", UserRole.USER);
        when(eventService.getEvent(1L)).thenReturn(event);
        when(userService.getByEmail("anna@x.com")).thenReturn(user);
        when(participantService.isActiveParticipant(9L, 1L)).thenReturn(participant);
        when(announcementRepository.findByEventIdAndPublishedAtIsNotNullAndAudienceIn(eq(1L), any(), any()))
                .thenReturn(Page.empty());

        service.listForUser("anna@x.com", 1L, Pageable.unpaged());

        ArgumentCaptor<Collection<AnnouncementAudience>> audiences = ArgumentCaptor.forClass(Collection.class);
        verify(announcementRepository).findByEventIdAndPublishedAtIsNotNullAndAudienceIn(eq(1L), audiences.capture(), any());
        return audiences.getValue();
    }

    private void stubCreate() {
        when(eventService.getEvent(1L)).thenReturn(event);
        when(userService.getByEmail("admin@x.com")).thenReturn(admin);
        when(announcementRepository.saveAndFlush(any(Announcement.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
    }
}
