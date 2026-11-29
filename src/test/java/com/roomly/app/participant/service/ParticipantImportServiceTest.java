package com.roomly.app.participant.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.roomly.app.common.exception.InvalidEventRequestException;
import com.roomly.app.common.exception.InvalidImportFileException;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.event.enums.EventStatus;
import com.roomly.app.event.service.EventAccessService;
import com.roomly.app.event.service.EventService;
import com.roomly.app.participant.component.parser.CsvParticipantParser;
import com.roomly.app.participant.component.parser.JsonParticipantParser;
import com.roomly.app.participant.dto.ImportError;
import com.roomly.app.participant.dto.ImportResultResponse;
import com.roomly.app.participant.dto.ParticipantImportRow;
import com.roomly.app.participant.entity.Participant;
import com.roomly.app.participant.entity.Registration;
import com.roomly.app.participant.enums.RegistrationSource;
import com.roomly.app.participant.enums.RegistrationStatus;
import com.roomly.app.participant.repository.RegistrationRepository;
import com.roomly.app.support.TestEntities;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import tools.jackson.databind.json.JsonMapper;

@ExtendWith(MockitoExtension.class)
class ParticipantImportServiceTest {

    private static final Long EVENT_ID = 1L;
    private static final Validator VALIDATOR = Validation.buildDefaultValidatorFactory().getValidator();

    @Mock
    private EventService eventService;

    @Mock
    private ParticipantService participantService;

    @Mock
    private RegistrationRepository registrationRepository;

    private ParticipantImportService service;
    private Event event;

    @BeforeEach
    void setUp() {
        service = new ParticipantImportService(
                List.of(new CsvParticipantParser(), new JsonParticipantParser(JsonMapper.builder().build())),
                VALIDATOR, eventService, new EventAccessService(), participantService, registrationRepository);
        event = TestEntities.event(EVENT_ID, EventCategory.EXTERNAL, EventStatus.PUBLISHED);
    }

    @Test
    void importsValidRowsAndReportsInvalidAndDuplicateOnes() {
        when(eventService.getEvent(EVENT_ID)).thenReturn(event);
        stubParticipants();

        ImportResultResponse result = service.importRows(EVENT_ID, List.of(
                row(2, "alice@example.com", "Alice", "Smith"),
                row(3, "not-an-email", "Bad", "Email"),
                row(4, "bob@example.com", null, "Jones"),
                row(5, "ALICE@example.com", "Alice", "Again")
        ));

        assertThat(result.totalRows()).isEqualTo(4);
        assertThat(result.imported()).isEqualTo(1);
        assertThat(result.alreadyRegistered()).isZero();
        assertThat(result.errors()).extracting(ImportError::row).containsExactly(3, 4, 5);
        assertThat(result.errors().get(0).message()).contains("email");
        assertThat(result.errors().get(1).message()).contains("firstName");
        assertThat(result.errors().get(2).message()).isEqualTo("Duplicate email in file");

        ArgumentCaptor<Registration> saved = ArgumentCaptor.forClass(Registration.class);
        verify(registrationRepository).save(saved.capture());
        assertThat(saved.getValue().getSource()).isEqualTo(RegistrationSource.IMPORT);
        assertThat(saved.getValue().getStatus()).isEqualTo(RegistrationStatus.REGISTERED);
    }

    @Test
    void countsAlreadyRegisteredParticipants() {
        when(eventService.getEvent(EVENT_ID)).thenReturn(event);
        Participant participant = TestEntities.participant(10L, "alice@example.com", null);
        when(participantService.findOrCreate(anyString(), any(), any(), any(), any())).thenReturn(participant);
        when(registrationRepository.findByEventIdAndParticipantId(EVENT_ID, 10L)).thenReturn(Optional.of(
                TestEntities.registration(5L, event, participant, RegistrationStatus.CHECKED_IN)));

        ImportResultResponse result = service.importRows(EVENT_ID, List.of(row(2, "alice@example.com", "Alice", "S")));

        assertThat(result.imported()).isZero();
        assertThat(result.alreadyRegistered()).isEqualTo(1);
        verify(registrationRepository, never()).save(any());
    }

    @Test
    void reactivatesCancelledRegistration() {
        when(eventService.getEvent(EVENT_ID)).thenReturn(event);
        Participant participant = TestEntities.participant(10L, "alice@example.com", null);
        Registration cancelled = TestEntities.registration(5L, event, participant, RegistrationStatus.CANCELLED);
        when(participantService.findOrCreate(anyString(), any(), any(), any(), any())).thenReturn(participant);
        when(registrationRepository.findByEventIdAndParticipantId(EVENT_ID, 10L)).thenReturn(Optional.of(cancelled));

        ImportResultResponse result = service.importRows(EVENT_ID, List.of(row(2, "alice@example.com", "Alice", "S")));

        assertThat(result.imported()).isEqualTo(1);
        assertThat(cancelled.getStatus()).isEqualTo(RegistrationStatus.REGISTERED);
        verify(registrationRepository).save(cancelled);
    }

    @Test
    void rejectsImportIntoFinishedEvent() {
        when(eventService.getEvent(EVENT_ID))
                .thenReturn(TestEntities.event(EVENT_ID, EventCategory.EXTERNAL, EventStatus.FINISHED));

        assertThatThrownBy(() -> service.importRows(EVENT_ID, List.of(row(2, "a@x.com", "A", "B"))))
                .isInstanceOf(InvalidEventRequestException.class);
    }

    @Test
    void rejectsTooManyRows() {
        when(eventService.getEvent(EVENT_ID)).thenReturn(event);
        List<ParticipantImportRow> rows = new ArrayList<>();
        IntStream.range(0, ParticipantImportService.MAX_ROWS + 1)
                .forEach(i -> rows.add(row(i + 2, "u" + i + "@x.com", "A", "B")));

        assertThatThrownBy(() -> service.importRows(EVENT_ID, rows))
                .isInstanceOf(InvalidImportFileException.class)
                .hasMessageContaining("more than");
    }

    @Test
    void importsCsvFileThroughMatchingParser() {
        when(eventService.getEvent(EVENT_ID)).thenReturn(event);
        stubParticipants();
        MockMultipartFile file = new MockMultipartFile("file", "people.csv", "text/csv",
                "email,first_name,last_name\na@x.com,A,B\nb@x.com,C,D\n".getBytes(StandardCharsets.UTF_8));

        ImportResultResponse result = service.importFile(EVENT_ID, file);

        assertThat(result.imported()).isEqualTo(2);
        assertThat(result.errors()).isEmpty();
    }

    @Test
    void rejectsUnsupportedFileType() {
        MockMultipartFile file = new MockMultipartFile("file", "people.txt", "text/plain", "x".getBytes());

        assertThatThrownBy(() -> service.importFile(EVENT_ID, file))
                .isInstanceOf(InvalidImportFileException.class)
                .hasMessageContaining("Unsupported");
    }

    @Test
    void rejectsEmptyFile() {
        MockMultipartFile file = new MockMultipartFile("file", "people.csv", "text/csv", new byte[0]);

        assertThatThrownBy(() -> service.importFile(EVENT_ID, file)).isInstanceOf(InvalidImportFileException.class);
    }

    private void stubParticipants() {
        AtomicLong ids = new AtomicLong(100);
        when(participantService.findOrCreate(anyString(), any(), any(), any(), any()))
                .thenAnswer(invocation -> TestEntities.participant(ids.incrementAndGet(), invocation.getArgument(0), null));
        when(registrationRepository.findByEventIdAndParticipantId(any(), any())).thenReturn(Optional.empty());
    }

    private static ParticipantImportRow row(int number, String email, String firstName, String lastName) {
        return new ParticipantImportRow(number, email, firstName, lastName, null, null);
    }
}
