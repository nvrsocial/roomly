package com.roomly.app.participant.controller;

import com.roomly.app.common.dto.PageResponse;
import com.roomly.app.participant.dto.RegistrationResponse;
import com.roomly.app.participant.service.ParticipantService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class ParticipantController {

    private final ParticipantService participantService;

    @PostMapping("/api/events/{eventId}/registration")
    @ResponseStatus(HttpStatus.CREATED)
    public RegistrationResponse register(Authentication authentication, @PathVariable Long eventId) {
        return participantService.register(authentication.getName(), eventId);
    }

    @GetMapping("/api/events/{eventId}/registration")
    public RegistrationResponse getMyRegistration(Authentication authentication, @PathVariable Long eventId) {
        return participantService.getMyRegistration(authentication.getName(), eventId);
    }

    @DeleteMapping("/api/events/{eventId}/registration")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(Authentication authentication, @PathVariable Long eventId) {
        participantService.cancel(authentication.getName(), eventId);
    }

    @GetMapping("/api/users/me/registrations")
    public PageResponse<RegistrationResponse> getMyRegistrations(
            Authentication authentication,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return participantService.getMyRegistrations(authentication.getName(), pageable);
    }
}
