package com.roomly.app.announcement.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class AnnouncementScheduler {

    private final AnnouncementService announcementService;

    @Scheduled(fixedDelayString = "${app.announcements.publish-interval:PT30S}")
    public void publishDueAnnouncements() {
        int published = announcementService.publishDue();
        if (published > 0) {
            log.info("Published {} scheduled announcement(s)", published);
        }
    }
}
