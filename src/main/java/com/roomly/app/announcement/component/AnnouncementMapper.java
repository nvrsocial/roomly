package com.roomly.app.announcement.component;

import com.roomly.app.announcement.dto.AnnouncementResponse;
import com.roomly.app.announcement.entity.Announcement;
import org.springframework.stereotype.Component;

@Component
public class AnnouncementMapper {

    public AnnouncementResponse toResponse(Announcement announcement) {
        return new AnnouncementResponse(
                announcement.getId(),
                announcement.getEvent().getId(),
                announcement.getTitle(),
                announcement.getBody(),
                announcement.getAudience(),
                announcement.getPriority(),
                announcement.getPublishAt(),
                announcement.getPublishedAt(),
                announcement.isPublished(),
                announcement.getAuthor() != null ? announcement.getAuthor().getFullName() : null,
                announcement.getCreatedAt(),
                announcement.getUpdatedAt()
        );
    }
}
