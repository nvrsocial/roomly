package com.roomly.app.participant.repository;

import com.roomly.app.participant.entity.Participant;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ParticipantRepository extends JpaRepository<Participant, Long> {

    Optional<Participant> findByEmail(String email);

    Optional<Participant> findByUserId(Long userId);
}
