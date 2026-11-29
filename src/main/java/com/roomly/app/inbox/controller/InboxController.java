package com.roomly.app.inbox.controller;

import com.roomly.app.common.dto.PageResponse;
import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.inbox.dto.InboxMessageResponse;
import com.roomly.app.inbox.dto.UnreadCountResponse;
import com.roomly.app.inbox.dto.UpdateInboxItemRequest;
import com.roomly.app.inbox.service.InboxService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/inbox")
@RequiredArgsConstructor
public class InboxController {

    private final InboxService inboxService;

    @GetMapping
    public PageResponse<InboxMessageResponse> list(
            Authentication authentication,
            @RequestParam(required = false) EventCategory category,
            @RequestParam(required = false) Boolean unread,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return inboxService.list(authentication.getName(), category, unread, pageable);
    }

    @GetMapping("/unread-count")
    public UnreadCountResponse unreadCount(Authentication authentication) {
        return inboxService.unreadCount(authentication.getName());
    }

    @GetMapping("/{id}")
    public InboxMessageResponse get(Authentication authentication, @PathVariable Long id) {
        return inboxService.get(authentication.getName(), id);
    }

    @PatchMapping("/{id}")
    public InboxMessageResponse update(Authentication authentication, @PathVariable Long id,
                                       @Valid @RequestBody UpdateInboxItemRequest request) {
        return inboxService.update(authentication.getName(), id, request);
    }

    @PostMapping("/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markAllRead(Authentication authentication,
                            @RequestParam(required = false) EventCategory category) {
        inboxService.markAllRead(authentication.getName(), category);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(Authentication authentication, @PathVariable Long id) {
        inboxService.delete(authentication.getName(), id);
    }
}
