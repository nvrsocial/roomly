package com.roomly.app.inbox.repository;

import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.inbox.entity.InboxItem;
import com.roomly.app.inbox.entity.Message;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.jpa.domain.Specification;

public final class InboxSpecifications {

    private InboxSpecifications() {
    }

    public static Specification<InboxItem> inbox(Long recipientId, EventCategory category, Boolean unread) {
        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("recipient").get("id"), recipientId));
            if (category != null) {
                predicates.add(cb.equal(root.get("message").get("category"), category));
            }
            if (Boolean.TRUE.equals(unread)) {
                predicates.add(cb.isNull(root.get("readAt")));
            } else if (Boolean.FALSE.equals(unread)) {
                predicates.add(cb.isNotNull(root.get("readAt")));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    public static Specification<Message> messages(Long eventId, EventCategory category) {
        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (eventId != null) {
                predicates.add(cb.equal(root.get("event").get("id"), eventId));
            }
            if (category != null) {
                predicates.add(cb.equal(root.get("category"), category));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }
}
