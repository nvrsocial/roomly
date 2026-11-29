package com.roomly.app.inbox.controller;

import com.roomly.app.common.dto.PageResponse;
import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.inbox.dto.MessageResponse;
import com.roomly.app.inbox.dto.SendMessageRequest;
import com.roomly.app.inbox.dto.UpdateMessageRequest;
import com.roomly.app.inbox.service.MessageService;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/messages")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminMessageController {

    private final MessageService messageService;

    @GetMapping
    public PageResponse<MessageResponse> search(
            @RequestParam(required = false) Long eventId,
            @RequestParam(required = false) EventCategory category,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return messageService.search(eventId, category, pageable);
    }

    @GetMapping("/{id}")
    public MessageResponse getById(@PathVariable Long id) {
        return messageService.getById(id);
    }

    @PostMapping
    public ResponseEntity<MessageResponse> send(@Valid @RequestBody SendMessageRequest request,
                                                Authentication authentication) {
        MessageResponse sent = messageService.send(request, authentication.getName());
        return ResponseEntity.created(URI.create("/api/admin/messages/" + sent.id())).body(sent);
    }

    @PatchMapping("/{id}")
    public MessageResponse update(@PathVariable Long id, @Valid @RequestBody UpdateMessageRequest request) {
        return messageService.update(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        messageService.delete(id);
    }
}
