package com.roomly.app.announcement.controller;

import com.roomly.app.announcement.dto.AnnouncementRequest;
import com.roomly.app.announcement.dto.AnnouncementResponse;
import com.roomly.app.announcement.dto.UpdateAnnouncementRequest;
import com.roomly.app.announcement.service.AnnouncementService;
import com.roomly.app.common.dto.PageResponse;
import jakarta.validation.Valid;
import java.net.URI;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminAnnouncementController {

    private final AnnouncementService announcementService;

    @GetMapping("/events/{eventId}/announcements")
    public PageResponse<AnnouncementResponse> list(
            @PathVariable Long eventId,
            @PageableDefault(size = 20, sort = "publishAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return announcementService.listForAdmin(eventId, pageable);
    }

    @PostMapping("/events/{eventId}/announcements")
    public ResponseEntity<AnnouncementResponse> create(@PathVariable Long eventId,
                                                       @Valid @RequestBody AnnouncementRequest request,
                                                       Authentication authentication) {
        AnnouncementResponse created = announcementService.create(eventId, request, authentication.getName());
        return ResponseEntity.created(URI.create("/api/admin/announcements/" + created.id())).body(created);
    }

    @GetMapping("/announcements/{id}")
    public AnnouncementResponse get(@PathVariable Long id) {
        return announcementService.getForAdmin(id);
    }

    @PatchMapping("/announcements/{id}")
    public AnnouncementResponse update(@PathVariable Long id, @Valid @RequestBody UpdateAnnouncementRequest request) {
        return announcementService.update(id, request);
    }

    @DeleteMapping("/announcements/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        announcementService.delete(id);
    }
}
