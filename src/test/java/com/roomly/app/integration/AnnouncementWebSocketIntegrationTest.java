package com.roomly.app.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.roomly.app.TestcontainersConfiguration;
import com.roomly.app.announcement.component.AnnouncementPublisher;
import com.roomly.app.announcement.dto.AnnouncementRequest;
import com.roomly.app.announcement.enums.AnnouncementAudience;
import com.roomly.app.announcement.enums.AnnouncementPriority;
import com.roomly.app.announcement.service.AnnouncementService;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.event.enums.EventStatus;
import com.roomly.app.event.repository.EventRepository;
import com.roomly.app.support.TestEntities;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.enums.UserRole;
import com.roomly.app.user.repository.UserRepository;
import java.lang.reflect.Type;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.messaging.converter.JacksonJsonMessageConverter;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class AnnouncementWebSocketIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private AnnouncementService announcementService;

    @Autowired
    private EventRepository eventRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private WebSocketStompClient stompClient;
    private StompSession session;
    private final BlockingQueue<Map<String, Object>> received = new LinkedBlockingQueue<>();

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("TRUNCATE announcements, events, users RESTART IDENTITY CASCADE");
        stompClient = new WebSocketStompClient(new StandardWebSocketClient());
        stompClient.setMessageConverter(new JacksonJsonMessageConverter());
    }

    @AfterEach
    void tearDown() {
        if (session != null && session.isConnected()) {
            session.disconnect();
        }
        stompClient.stop();
    }

    @Test
    void publicAnnouncementIsPushedToEventTopic() throws Exception {
        Event event = publishedEvent();
        subscribe(event.getId());

        announcementService.create(event.getId(),
                new AnnouncementRequest("Doors open", "Welcome!", AnnouncementAudience.ALL,
                        AnnouncementPriority.HIGH, null), admin().getEmail());

        Map<String, Object> message = received.poll(5, TimeUnit.SECONDS);
        assertThat(message).isNotNull();
        assertThat(message).containsEntry("title", "Doors open").containsEntry("priority", "HIGH");
    }

    @Test
    void participantOnlyAnnouncementIsNotPushed() throws Exception {
        Event event = publishedEvent();
        subscribe(event.getId());

        announcementService.create(event.getId(),
                new AnnouncementRequest("Secret", "Only participants", AnnouncementAudience.PARTICIPANTS,
                        null, null), admin().getEmail());

        assertThat(received.poll(1, TimeUnit.SECONDS)).isNull();
    }

    private void subscribe(Long eventId) throws Exception {
        session = stompClient.connectAsync("ws://localhost:" + port + "/ws", new WebSocketHttpHeaders(),
                new StompSessionHandlerAdapter() {
                }).get(5, TimeUnit.SECONDS);
        session.subscribe(AnnouncementPublisher.topic(eventId), new StompFrameHandler() {
            @Override
            public Type getPayloadType(StompHeaders headers) {
                return Map.class;
            }

            @Override
            @SuppressWarnings("unchecked")
            public void handleFrame(StompHeaders headers, Object payload) {
                received.add((Map<String, Object>) payload);
            }
        });
        Thread.sleep(300);
    }

    private Event publishedEvent() {
        Instant start = Instant.now().plus(Duration.ofDays(1));
        return eventRepository.save(TestEntities.event(null, "Live", EventCategory.EXTERNAL, EventStatus.PUBLISHED,
                start, start.plus(Duration.ofHours(2))));
    }

    private User admin() {
        User admin = TestEntities.user(null, "admin@x.com", UserRole.ADMIN);
        return userRepository.save(admin);
    }
}
