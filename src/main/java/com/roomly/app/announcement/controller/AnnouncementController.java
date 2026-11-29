package com.roomly.app.announcement.controller;

import com.roomly.app.announcement.dto.AnnouncementResponse;
import com.roomly.app.announcement.service.AnnouncementService;
import com.roomly.app.common.dto.PageResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class AnnouncementController {

    private final AnnouncementService announcementService;

    @GetMapping("/api/events/{eventId}/announcements")
    public PageResponse<AnnouncementResponse> list(
            Authentication authentication,
            @PathVariable Long eventId,
            @PageableDefault(size = 20, sort = "publishedAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return announcementService.listForUser(authentication.getName(), eventId, pageable);
    }
}
