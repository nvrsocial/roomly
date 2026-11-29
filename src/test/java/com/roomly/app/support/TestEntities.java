package com.roomly.app.support;

import com.roomly.app.announcement.entity.Announcement;
import com.roomly.app.announcement.enums.AnnouncementAudience;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.event.enums.EventStatus;
import com.roomly.app.meal.entity.MealVoucher;
import com.roomly.app.meal.enums.MealType;
import com.roomly.app.participant.entity.Participant;
import com.roomly.app.participant.entity.Registration;
import com.roomly.app.participant.enums.RegistrationSource;
import com.roomly.app.participant.enums.RegistrationStatus;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.enums.UserRole;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;

public final class TestEntities {

    public static final Instant FUTURE_START = Instant.parse("2030-01-10T10:00:00Z");

    private TestEntities() {
    }

    public static User user(Long id, String email, UserRole role) {
        User user = new User();
        user.setId(id);
        user.setEmail(email);
        user.setPasswordHash("hash");
        user.setFirstName("Test");
        user.setLastName("User");
        user.setRole(role);
        return user;
    }

    public static Event event(Long id, EventCategory category, EventStatus status) {
        return event(id, "Event " + id, category, status, FUTURE_START, FUTURE_START.plus(Duration.ofHours(2)));
    }

    public static Event event(Long id, String title, EventCategory category, EventStatus status,
                              Instant startsAt, Instant endsAt) {
        Event event = new Event();
        event.setId(id);
        event.setTitle(title);
        event.setCategory(category);
        event.setStatus(status);
        event.setStartsAt(startsAt);
        event.setEndsAt(endsAt);
        return event;
    }

    public static Participant participant(Long id, String email, User user) {
        Participant participant = new Participant();
        participant.setId(id);
        participant.setEmail(email);
        participant.setFirstName("Pat");
        participant.setLastName("Participant");
        participant.setUser(user);
        return participant;
    }

    public static Registration registration(Long id, Event event, Participant participant, RegistrationStatus status) {
        Registration registration = new Registration(event, participant, RegistrationSource.ADMIN);
        registration.setId(id);
        registration.setStatus(status);
        return registration;
    }

    public static MealVoucher voucher(Long id, Registration registration, MealType mealType, LocalDate mealDate,
                                      String code) {
        MealVoucher voucher = new MealVoucher(registration, mealType, mealDate, code);
        voucher.setId(id);
        return voucher;
    }

    public static Announcement announcement(Long id, Event event, AnnouncementAudience audience, Instant publishAt) {
        Announcement announcement = new Announcement();
        announcement.setId(id);
        announcement.setEvent(event);
        announcement.setTitle("Announcement " + id);
        announcement.setBody("Body");
        announcement.setAudience(audience);
        announcement.setPublishAt(publishAt);
        return announcement;
    }
}
