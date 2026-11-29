package com.roomly.app.integration;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.event.enums.EventStatus;
import com.roomly.app.support.IntegrationTestBase;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.enums.UserRole;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

class AccessControlIntegrationTest extends IntegrationTestBase {

    @ParameterizedTest
    @ValueSource(strings = {"/api/users/me", "/api/events", "/api/inbox", "/api/users/me/meal-vouchers",
            "/api/admin/users", "/api/admin/events", "/api/admin/messages"})
    void anonymousRequestsGetJson401(String path) throws Exception {
        mockMvc.perform(get(path))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.path").value(path));
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/admin/users", "/api/admin/events", "/api/admin/messages"})
    void regularUsersGetJson403OnAdminEndpoints(String path) throws Exception {
        User user = createUser("user@x.com", UserRole.USER);

        mockMvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Access denied"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/admin/users", "/api/admin/events", "/api/admin/messages"})
    void adminsCanUseAdminEndpoints(String path) throws Exception {
        User admin = createUser("admin@x.com", UserRole.ADMIN);

        mockMvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isOk());
    }

    @Test
    void usersSeePublishedEventsButNotDrafts() throws Exception {
        User user = createUser("user@x.com", UserRole.USER);
        Event published = createEvent("Published", EventCategory.EXTERNAL, EventStatus.PUBLISHED);
        Event draft = createEvent("Draft", EventCategory.INTERNAL, EventStatus.DRAFT);

        mockMvc.perform(get("/api/events").header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(published.getId()));
        mockMvc.perform(get("/api/events/{id}", draft.getId()).header(HttpHeaders.AUTHORIZATION, bearer(user)))
                .andExpect(status().isNotFound());
    }

    @Test
    void disabledUserTokenStopsWorkingImmediately() throws Exception {
        User user = createUser("user@x.com", UserRole.USER);
        String token = bearer(user);
        user.setEnabled(false);
        userRepository.save(user);

        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void demotedAdminLosesAdminAccessImmediately() throws Exception {
        User admin = createUser("admin@x.com", UserRole.ADMIN);
        String token = bearer(admin);
        admin.setRole(UserRole.USER);
        userRepository.save(admin);

        mockMvc.perform(get("/api/admin/users").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isForbidden());
    }

    @Test
    void invalidTokenIsRejected() throws Exception {
        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer not.a.token"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void registrationLoginAndHealthArePublic() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("email", "new@x.com", "password", PASSWORD,
                                "firstName", "New", "lastName", "User"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.role").value("USER"));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("email", "NEW@x.com", "password", PASSWORD))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tokenType").value("Bearer"));

        mockMvc.perform(get("/actuator/health")).andExpect(status().isOk());
    }

    @Test
    void usersCannotOpenOtherUsersInboxItems() throws Exception {
        User admin = createUser("admin@x.com", UserRole.ADMIN);
        User anna = createUser("anna@x.com", UserRole.USER);
        User bob = createUser("bob@x.com", UserRole.USER);
        Event event = createEvent("Retro", EventCategory.INTERNAL, EventStatus.PUBLISHED);

        mockMvc.perform(post("/api/admin/messages")
                        .header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("eventId", event.getId(), "subject", "Hi", "body", "Hello",
                                "recipientIds", new Long[]{anna.getId()}))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.category").value("INTERNAL"));

        long itemId = body(mockMvc.perform(get("/api/inbox").header(HttpHeaders.AUTHORIZATION, bearer(anna)))
                .andExpect(status().isOk())
                .andReturn()).get("content").get(0).get("id").asLong();

        mockMvc.perform(get("/api/inbox/{id}", itemId).header(HttpHeaders.AUTHORIZATION, bearer(bob)))
                .andExpect(status().isNotFound());
    }
}
