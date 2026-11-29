package com.roomly.app.participant.service;

import com.roomly.app.common.exception.InvalidImportFileException;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.service.EventAccessService;
import com.roomly.app.event.service.EventService;
import com.roomly.app.participant.component.parser.ParticipantParser;
import com.roomly.app.participant.dto.ImportError;
import com.roomly.app.participant.dto.ImportResultResponse;
import com.roomly.app.participant.dto.ParticipantImportRow;
import com.roomly.app.participant.entity.Participant;
import com.roomly.app.participant.entity.Registration;
import com.roomly.app.participant.enums.RegistrationSource;
import com.roomly.app.participant.enums.RegistrationStatus;
import com.roomly.app.participant.repository.RegistrationRepository;
import com.roomly.app.user.entity.User;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class ParticipantImportService {

    static final int MAX_ROWS = 10_000;

    private final List<ParticipantParser> parsers;
    private final Validator validator;
    private final EventService eventService;
    private final EventAccessService eventAccessService;
    private final ParticipantService participantService;
    private final RegistrationRepository registrationRepository;

    @Transactional
    public ImportResultResponse importFile(Long eventId, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new InvalidImportFileException("File is empty");
        }
        ParticipantParser parser = parsers.stream()
                .filter(candidate -> candidate.supports(file.getOriginalFilename(), file.getContentType()))
                .findFirst()
                .orElseThrow(() -> new InvalidImportFileException("Unsupported file type, use .csv or .json"));
        try (InputStream input = file.getInputStream()) {
            return importRows(eventId, parser.parse(input));
        } catch (IOException e) {
            throw new InvalidImportFileException("Cannot read uploaded file");
        }
    }

    @Transactional
    public ImportResultResponse importRows(Long eventId, List<ParticipantImportRow> rows) {
        Event event = eventService.getEvent(eventId);
        eventAccessService.requireEditable(event);
        if (rows.size() > MAX_ROWS) {
            throw new InvalidImportFileException("File contains more than " + MAX_ROWS + " rows");
        }

        List<ImportError> errors = new ArrayList<>();
        Set<String> seenEmails = new HashSet<>();
        int imported = 0;
        int alreadyRegistered = 0;

        for (ParticipantImportRow row : rows) {
            Set<ConstraintViolation<ParticipantImportRow>> violations = validator.validate(row);
            if (!violations.isEmpty()) {
                errors.add(new ImportError(row.rowNumber(), row.email(), describe(violations)));
                continue;
            }
            String email = User.normalizeEmail(row.email());
            if (!seenEmails.add(email)) {
                errors.add(new ImportError(row.rowNumber(), email, "Duplicate email in file"));
                continue;
            }

            Participant participant = participantService.findOrCreate(email, row.firstName(), row.lastName(),
                    row.phone(), row.company());
            Optional<Registration> existing =
                    registrationRepository.findByEventIdAndParticipantId(eventId, participant.getId());
            if (existing.isPresent() && existing.get().getStatus().isActive()) {
                alreadyRegistered++;
                continue;
            }
            Registration registration =
                    existing.orElseGet(() -> new Registration(event, participant, RegistrationSource.IMPORT));
            registration.setStatus(RegistrationStatus.REGISTERED);
            registrationRepository.save(registration);
            imported++;
        }
        registrationRepository.flush();
        return new ImportResultResponse(rows.size(), imported, alreadyRegistered, errors);
    }

    private static String describe(Set<ConstraintViolation<ParticipantImportRow>> violations) {
        return violations.stream()
                .sorted(Comparator.comparing(violation -> violation.getPropertyPath().toString()))
                .map(violation -> violation.getPropertyPath() + " " + violation.getMessage())
                .collect(Collectors.joining("; "));
    }
}
