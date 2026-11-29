package com.roomly.app.participant.repository;

import com.roomly.app.participant.entity.Participant;
import com.roomly.app.participant.entity.Registration;
import com.roomly.app.participant.enums.RegistrationStatus;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.data.jpa.domain.Specification;

public final class RegistrationSpecifications {

    private RegistrationSpecifications() {
    }

    public static Specification<Registration> filter(Long eventId, RegistrationStatus status, String query) {
        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("event").get("id"), eventId));
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (query != null && !query.isBlank()) {
                Join<Registration, Participant> participant = root.join("participant");
                String pattern = "%" + escapeLike(query.trim().toLowerCase(Locale.ROOT)) + "%";
                predicates.add(cb.or(
                        cb.like(participant.<String>get("email"), pattern, '\\'),
                        cb.like(cb.lower(participant.<String>get("firstName")), pattern, '\\'),
                        cb.like(cb.lower(participant.<String>get("lastName")), pattern, '\\'),
                        cb.like(cb.lower(participant.<String>get("company")), pattern, '\\')
                ));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
