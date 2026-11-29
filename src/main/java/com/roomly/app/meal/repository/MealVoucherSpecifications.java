package com.roomly.app.meal.repository;

import com.roomly.app.meal.entity.MealVoucher;
import com.roomly.app.meal.enums.MealType;
import jakarta.persistence.criteria.Predicate;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.jpa.domain.Specification;

public final class MealVoucherSpecifications {

    private MealVoucherSpecifications() {
    }

    public static Specification<MealVoucher> forEvent(Long eventId, MealType mealType, LocalDate mealDate,
                                                      Boolean redeemed) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("registration").get("event").get("id"), eventId));
            addCommon(predicates, root, cb, mealType, mealDate, redeemed);
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    public static Specification<MealVoucher> forUser(Long userId, Long eventId) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("registration").get("participant").get("user").get("id"), userId));
            if (eventId != null) {
                predicates.add(cb.equal(root.get("registration").get("event").get("id"), eventId));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static void addCommon(List<Predicate> predicates, jakarta.persistence.criteria.Root<MealVoucher> root,
                                  jakarta.persistence.criteria.CriteriaBuilder cb, MealType mealType,
                                  LocalDate mealDate, Boolean redeemed) {
        if (mealType != null) {
            predicates.add(cb.equal(root.get("mealType"), mealType));
        }
        if (mealDate != null) {
            predicates.add(cb.equal(root.get("mealDate"), mealDate));
        }
        if (Boolean.TRUE.equals(redeemed)) {
            predicates.add(cb.isNotNull(root.get("redeemedAt")));
        } else if (Boolean.FALSE.equals(redeemed)) {
            predicates.add(cb.isNull(root.get("redeemedAt")));
        }
    }
}
