package com.roomly.app.integration;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.event.enums.EventStatus;
import com.roomly.app.support.IntegrationTestBase;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.enums.UserRole;
import java.io.IOException;
import java.io.InputStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.ResultActions;

class ImportIntegrationTest extends IntegrationTestBase {

    private User admin;
    private Event event;

    @BeforeEach
    void setUp() {
        admin = createUser("admin@x.com", UserRole.ADMIN);
        event = createEvent("Meetup", EventCategory.EXTERNAL, EventStatus.PUBLISHED);
    }

    @Test
    void importsCsvAndReportsRowErrors() throws Exception {
        importFile(resource("participants.csv", "text/csv"), admin)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRows").value(5))
                .andExpect(jsonPath("$.imported").value(3))
                .andExpect(jsonPath("$.alreadyRegistered").value(0))
                .andExpect(jsonPath("$.errors.length()").value(2))
                .andExpect(jsonPath("$.errors[0].row").value(5))
                .andExpect(jsonPath("$.errors[1].message").value("Duplicate email in file"));

        mockMvc.perform(get("/api/admin/events/{id}/participants", event.getId())
                        .header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content[0].source").value("IMPORT"));
    }

    @Test
    void reimportCountsAlreadyRegisteredParticipants() throws Exception {
        importFile(resource("participants.csv", "text/csv"), admin).andExpect(status().isOk());

        importFile(resource("participants.csv", "text/csv"), admin)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imported").value(0))
                .andExpect(jsonPath("$.alreadyRegistered").value(3));
    }

    @Test
    void importsJson() throws Exception {
        importFile(resource("participants.json", "application/json"), admin)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imported").value(2))
                .andExpect(jsonPath("$.errors[0].row").value(3));
    }

    @Test
    void importedParticipantIsLinkedToExistingAccount() throws Exception {
        User alice = createUser("alice@example.com", UserRole.USER);

        importFile(resource("participants.csv", "text/csv"), admin).andExpect(status().isOk());

        mockMvc.perform(get("/api/users/me/registrations").header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].eventId").value(event.getId()));
    }

    @Test
    void rejectsUnsupportedFileType() throws Exception {
        importFile(new MockMultipartFile("file", "people.txt", "text/plain", "x".getBytes()), admin)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Unsupported file type, use .csv or .json"));
    }

    @Test
    void rejectsImportIntoCancelledEvent() throws Exception {
        event.setStatus(EventStatus.CANCELLED);
        eventRepository.save(event);

        importFile(resource("participants.csv", "text/csv"), admin).andExpect(status().isBadRequest());
    }

    @Test
    void regularUsersCannotImport() throws Exception {
        User user = createUser("user@x.com", UserRole.USER);

        importFile(resource("participants.csv", "text/csv"), user).andExpect(status().isForbidden());
    }

    private ResultActions importFile(MockMultipartFile file, User actor) throws Exception {
        return mockMvc.perform(multipart("/api/admin/events/{id}/participants/import", event.getId())
                .file(file)
                .header(HttpHeaders.AUTHORIZATION, bearer(actor)));
    }

    private static MockMultipartFile resource(String name, String contentType) throws IOException {
        try (InputStream input = ImportIntegrationTest.class.getResourceAsStream("/" + name)) {
            return new MockMultipartFile("file", name, contentType, input.readAllBytes());
        }
    }
}
