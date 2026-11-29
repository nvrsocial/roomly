package com.roomly.app.support;

import com.roomly.app.TestcontainersConfiguration;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.event.enums.EventStatus;
import com.roomly.app.event.repository.EventRepository;
import com.roomly.app.security.JwtService;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.enums.UserRole;
import com.roomly.app.user.repository.UserRepository;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
public abstract class IntegrationTestBase {

    protected static final String PASSWORD = "password123";

    @Autowired
    protected MockMvc mockMvc;

    @Autowired
    protected JsonMapper jsonMapper;

    @Autowired
    protected JdbcTemplate jdbcTemplate;

    @Autowired
    protected UserRepository userRepository;

    @Autowired
    protected EventRepository eventRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtService jwtService;

    @BeforeEach
    void cleanDatabase() {
        jdbcTemplate.execute("""
                TRUNCATE inbox_items, messages, meal_vouchers, announcements,
                         registrations, participants, events, users RESTART IDENTITY CASCADE
                """);
    }

    protected User createUser(String email, UserRole role) {
        User user = new User();
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(PASSWORD));
        user.setFirstName("Test");
        user.setLastName(role == UserRole.ADMIN ? "Admin" : "User");
        user.setRole(role);
        return userRepository.save(user);
    }

    protected Event createEvent(String title, EventCategory category, EventStatus status) {
        Instant start = Instant.now().plus(Duration.ofDays(7));
        return eventRepository.save(
                TestEntities.event(null, title, category, status, start, start.plus(Duration.ofHours(3))));
    }

    protected String bearer(User user) {
        return "Bearer " + jwtService.generateToken(user);
    }

    protected String toJson(Object value) {
        return jsonMapper.writeValueAsString(value);
    }

    protected JsonNode body(MvcResult result) throws Exception {
        return jsonMapper.readTree(result.getResponse().getContentAsString());
    }
}
