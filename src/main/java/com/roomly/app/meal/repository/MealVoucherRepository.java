package com.roomly.app.meal.repository;

import com.roomly.app.meal.dto.MealStat;
import com.roomly.app.meal.entity.MealVoucher;
import com.roomly.app.meal.enums.MealType;
import com.roomly.app.user.entity.User;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MealVoucherRepository extends JpaRepository<MealVoucher, Long>, JpaSpecificationExecutor<MealVoucher> {

    @Override
    @EntityGraph(attributePaths = {"registration", "registration.event", "registration.participant"})
    Page<MealVoucher> findAll(Specification<MealVoucher> spec, Pageable pageable);

    @EntityGraph(attributePaths = {"registration", "registration.event", "registration.participant"})
    Optional<MealVoucher> findByCode(String code);

    @EntityGraph(attributePaths = {"registration", "registration.event", "registration.participant"})
    Optional<MealVoucher> findWithDetailsById(Long id);

    @EntityGraph(attributePaths = {"registration", "registration.event", "registration.participant"})
    Optional<MealVoucher> findByIdAndRegistrationParticipantUserId(Long id, Long userId);

    @Query("""
            select v.registration.id from MealVoucher v
            where v.registration.event.id = :eventId and v.mealType = :mealType and v.mealDate = :mealDate
            """)
    Set<Long> findRegistrationIdsWithVoucher(@Param("eventId") Long eventId,
                                             @Param("mealType") MealType mealType,
                                             @Param("mealDate") LocalDate mealDate);

    @Query("""
            select new com.roomly.app.meal.dto.MealStat(v.mealType, v.mealDate, count(v), count(v.redeemedAt))
            from MealVoucher v
            where v.registration.event.id = :eventId
            group by v.mealType, v.mealDate
            order by v.mealDate, v.mealType
            """)
    List<MealStat> findStats(@Param("eventId") Long eventId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update MealVoucher v set v.redeemedAt = :redeemedAt, v.redeemedBy = :redeemedBy
            where v.id = :id and v.redeemedAt is null
            """)
    int redeem(@Param("id") Long id, @Param("redeemedAt") Instant redeemedAt, @Param("redeemedBy") User redeemedBy);
}
