package com.roomly.app.announcement.component;

import com.roomly.app.announcement.dto.AnnouncementResponse;
import com.roomly.app.announcement.entity.Announcement;
import com.roomly.app.announcement.enums.AnnouncementAudience;
import com.roomly.app.event.enums.EventStatus;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Component
@RequiredArgsConstructor
public class AnnouncementPublisher {

    private final SimpMessagingTemplate messagingTemplate;
    private final AnnouncementMapper announcementMapper;

    public static String topic(Long eventId) {
        return "/topic/events/" + eventId + "/announcements";
    }

    public void publishAfterCommit(Announcement announcement) {
        if (announcement.getAudience() != AnnouncementAudience.ALL
                || announcement.getEvent().getStatus() == EventStatus.DRAFT) {
            return;
        }
        AnnouncementResponse payload = announcementMapper.toResponse(announcement);
        Long eventId = announcement.getEvent().getId();
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    messagingTemplate.convertAndSend(topic(eventId), payload);
                }
            });
        } else {
            messagingTemplate.convertAndSend(topic(eventId), payload);
        }
    }
}
