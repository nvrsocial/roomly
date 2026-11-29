package com.roomly.app.announcement.service;

import com.roomly.app.announcement.component.AnnouncementMapper;
import com.roomly.app.announcement.component.AnnouncementPublisher;
import com.roomly.app.announcement.dto.AnnouncementRequest;
import com.roomly.app.announcement.dto.AnnouncementResponse;
import com.roomly.app.announcement.dto.UpdateAnnouncementRequest;
import com.roomly.app.announcement.entity.Announcement;
import com.roomly.app.announcement.enums.AnnouncementAudience;
import com.roomly.app.announcement.enums.AnnouncementPriority;
import com.roomly.app.announcement.repository.AnnouncementRepository;
import com.roomly.app.common.dto.PageResponse;
import com.roomly.app.common.exception.AnnouncementNotFoundException;
import com.roomly.app.common.exception.BadRequestException;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.service.EventAccessService;
import com.roomly.app.event.service.EventService;
import com.roomly.app.participant.service.ParticipantService;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.service.UserService;
import java.time.Clock;
import java.time.Instant;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AnnouncementService {

    private final AnnouncementRepository announcementRepository;
    private final AnnouncementMapper announcementMapper;
    private final AnnouncementPublisher announcementPublisher;
    private final EventService eventService;
    private final EventAccessService eventAccessService;
    private final ParticipantService participantService;
    private final UserService userService;
    private final Clock clock;

    public PageResponse<AnnouncementResponse> listForAdmin(Long eventId, Pageable pageable) {
        eventService.getEvent(eventId);
        return PageResponse.from(announcementRepository.findByEventId(eventId, pageable)
                .map(announcementMapper::toResponse));
    }

    public AnnouncementResponse getForAdmin(Long id) {
        return announcementMapper.toResponse(getAnnouncement(id));
    }

    public PageResponse<AnnouncementResponse> listForUser(String email, Long eventId, Pageable pageable) {
        Event event = eventService.getEvent(eventId);
        eventAccessService.requireVisibleToUsers(event);
        User user = userService.getByEmail(email);
        Set<AnnouncementAudience> audiences = participantService.isActiveParticipant(user.getId(), eventId)
                ? EnumSet.allOf(AnnouncementAudience.class)
                : EnumSet.of(AnnouncementAudience.ALL);
        return PageResponse.from(
                announcementRepository.findByEventIdAndPublishedAtIsNotNullAndAudienceIn(eventId, audiences, pageable)
                        .map(announcementMapper::toResponse)
        );
    }

    @Transactional
    public AnnouncementResponse create(Long eventId, AnnouncementRequest request, String authorEmail) {
        Event event = eventService.getEvent(eventId);
        Instant now = clock.instant();
        Announcement announcement = new Announcement();
        announcement.setEvent(event);
        announcement.setAuthor(userService.getByEmail(authorEmail));
        announcement.setTitle(request.title().trim());
        announcement.setBody(request.body());
        announcement.setAudience(request.audience() != null ? request.audience() : AnnouncementAudience.ALL);
        announcement.setPriority(request.priority() != null ? request.priority() : AnnouncementPriority.NORMAL);
        announcement.setPublishAt(request.publishAt() != null && request.publishAt().isAfter(now)
                ? request.publishAt() : now);
        if (!announcement.getPublishAt().isAfter(now)) {
            announcement.setPublishedAt(now);
        }
        announcementRepository.saveAndFlush(announcement);
        if (announcement.isPublished()) {
            announcementPublisher.publishAfterCommit(announcement);
        }
        return announcementMapper.toResponse(announcement);
    }

    @Transactional
    public AnnouncementResponse update(Long id, UpdateAnnouncementRequest request) {
        Announcement announcement = getAnnouncement(id);
        if (request.title() != null) {
            announcement.setTitle(request.title().trim());
        }
        if (request.body() != null) {
            announcement.setBody(request.body());
        }
        if (request.audience() != null) {
            announcement.setAudience(request.audience());
        }
        if (request.priority() != null) {
            announcement.setPriority(request.priority());
        }
        if (request.publishAt() != null) {
            if (announcement.isPublished()) {
                throw new BadRequestException("Announcement is already published, publishAt cannot be changed");
            }
            Instant now = clock.instant();
            announcement.setPublishAt(request.publishAt().isAfter(now) ? request.publishAt() : now);
        }
        return announcementMapper.toResponse(announcementRepository.saveAndFlush(announcement));
    }

    @Transactional
    public void delete(Long id) {
        announcementRepository.delete(getAnnouncement(id));
        announcementRepository.flush();
    }

    @Transactional
    public int publishDue() {
        Instant now = clock.instant();
        List<Announcement> due =
                announcementRepository.findTop100ByPublishedAtIsNullAndPublishAtLessThanEqualOrderByPublishAtAsc(now);
        for (Announcement announcement : due) {
            announcement.setPublishedAt(now);
            announcementPublisher.publishAfterCommit(announcement);
        }
        return due.size();
    }

    private Announcement getAnnouncement(Long id) {
        return announcementRepository.findWithDetailsById(id)
                .orElseThrow(() -> new AnnouncementNotFoundException("Announcement not found: " + id));
    }
}
