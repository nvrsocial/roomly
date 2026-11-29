package com.roomly.app.participant.repository;

import com.roomly.app.participant.entity.Registration;
import com.roomly.app.participant.enums.RegistrationStatus;
import com.roomly.app.user.entity.User;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RegistrationRepository extends JpaRepository<Registration, Long>, JpaSpecificationExecutor<Registration> {

    @Override
    @EntityGraph(attributePaths = {"event", "participant", "participant.user"})
    Page<Registration> findAll(Specification<Registration> spec, Pageable pageable);

    @EntityGraph(attributePaths = {"event", "participant", "participant.user"})
    Optional<Registration> findByIdAndEventId(Long id, Long eventId);

    Optional<Registration> findByEventIdAndParticipantId(Long eventId, Long participantId);

    @EntityGraph(attributePaths = {"event"})
    Optional<Registration> findByEventIdAndParticipantUserId(Long eventId, Long userId);

    @EntityGraph(attributePaths = {"event"})
    Page<Registration> findByParticipantUserId(Long userId, Pageable pageable);

    @EntityGraph(attributePaths = {"participant"})
    List<Registration> findAllByEventIdAndStatusIn(Long eventId, Collection<RegistrationStatus> statuses);

    long countByEventIdAndStatusIn(Long eventId, Collection<RegistrationStatus> statuses);

    boolean existsByEventIdAndParticipantUserIdAndStatusIn(Long eventId, Long userId,
                                                          Collection<RegistrationStatus> statuses);

    @Query("""
            select distinct u from Registration r
            join r.participant p
            join p.user u
            where r.event.id = :eventId and r.status in :statuses and u.enabled = true
            """)
    List<User> findRecipientUsers(@Param("eventId") Long eventId,
                                  @Param("statuses") Collection<RegistrationStatus> statuses);
}
