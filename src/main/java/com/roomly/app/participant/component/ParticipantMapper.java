package com.roomly.app.participant.component;

import com.roomly.app.event.entity.Event;
import com.roomly.app.participant.dto.ParticipantResponse;
import com.roomly.app.participant.dto.RegistrationResponse;
import com.roomly.app.participant.entity.Participant;
import com.roomly.app.participant.entity.Registration;
import org.springframework.stereotype.Component;

@Component
public class ParticipantMapper {

    public ParticipantResponse toResponse(Registration registration) {
        Participant participant = registration.getParticipant();
        return new ParticipantResponse(
                registration.getId(),
                participant.getId(),
                registration.getEvent().getId(),
                participant.getEmail(),
                participant.getFirstName(),
                participant.getLastName(),
                participant.getPhone(),
                participant.getCompany(),
                participant.getUser() != null ? participant.getUser().getId() : null,
                registration.getStatus(),
                registration.getSource(),
                registration.getCreatedAt()
        );
    }

    public RegistrationResponse toRegistrationResponse(Registration registration) {
        Event event = registration.getEvent();
        return new RegistrationResponse(
                registration.getId(),
                event.getId(),
                event.getTitle(),
                event.getCategory(),
                event.getStatus(),
                event.getStartsAt(),
                event.getEndsAt(),
                registration.getStatus(),
                registration.getCreatedAt()
        );
    }
}
