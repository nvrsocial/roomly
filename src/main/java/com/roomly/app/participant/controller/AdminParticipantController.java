package com.roomly.app.participant.controller;

import com.roomly.app.common.dto.PageResponse;
import com.roomly.app.participant.dto.AddParticipantRequest;
import com.roomly.app.participant.dto.ChangeRegistrationStatusRequest;
import com.roomly.app.participant.dto.ImportResultResponse;
import com.roomly.app.participant.dto.ParticipantResponse;
import com.roomly.app.participant.enums.RegistrationStatus;
import com.roomly.app.participant.service.ParticipantImportService;
import com.roomly.app.participant.service.ParticipantService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/admin/events/{eventId}/participants")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminParticipantController {

    private final ParticipantService participantService;
    private final ParticipantImportService participantImportService;

    @GetMapping
    public PageResponse<ParticipantResponse> list(
            @PathVariable Long eventId,
            @RequestParam(required = false) RegistrationStatus status,
            @RequestParam(required = false) String query,
            @PageableDefault(size = 50, sort = "createdAt", direction = Sort.Direction.ASC) Pageable pageable) {
        return participantService.list(eventId, status, query, pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ParticipantResponse add(@PathVariable Long eventId, @Valid @RequestBody AddParticipantRequest request) {
        return participantService.add(eventId, request);
    }

    @PostMapping(path = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ImportResultResponse importParticipants(@PathVariable Long eventId,
                                                   @RequestPart("file") MultipartFile file) {
        return participantImportService.importFile(eventId, file);
    }

    @PatchMapping("/{registrationId}/status")
    public ParticipantResponse changeStatus(@PathVariable Long eventId, @PathVariable Long registrationId,
                                            @Valid @RequestBody ChangeRegistrationStatusRequest request) {
        return participantService.changeStatus(eventId, registrationId, request);
    }

    @DeleteMapping("/{registrationId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@PathVariable Long eventId, @PathVariable Long registrationId) {
        participantService.remove(eventId, registrationId);
    }
}
