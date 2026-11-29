package com.roomly.app.participant.service;

import com.roomly.app.common.dto.PageResponse;
import com.roomly.app.common.exception.BadRequestException;
import com.roomly.app.common.exception.ConflictException;
import com.roomly.app.common.exception.EventNotFoundException;
import com.roomly.app.common.exception.RegistrationNotFoundException;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventStatus;
import com.roomly.app.event.repository.EventRepository;
import com.roomly.app.event.service.EventAccessService;
import com.roomly.app.event.service.EventService;
import com.roomly.app.participant.component.ParticipantMapper;
import com.roomly.app.participant.dto.AddParticipantRequest;
import com.roomly.app.participant.dto.ChangeRegistrationStatusRequest;
import com.roomly.app.participant.dto.ParticipantResponse;
import com.roomly.app.participant.dto.RegistrationResponse;
import com.roomly.app.participant.entity.Participant;
import com.roomly.app.participant.entity.Registration;
import com.roomly.app.participant.enums.RegistrationSource;
import com.roomly.app.participant.enums.RegistrationStatus;
import com.roomly.app.participant.repository.ParticipantRepository;
import com.roomly.app.participant.repository.RegistrationRepository;
import com.roomly.app.participant.repository.RegistrationSpecifications;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.repository.UserRepository;
import com.roomly.app.user.service.UserService;
import java.time.Instant;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ParticipantService {

    public static final Set<RegistrationStatus> ACTIVE_STATUSES =
            EnumSet.of(RegistrationStatus.REGISTERED, RegistrationStatus.CHECKED_IN);

    private final ParticipantRepository participantRepository;
    private final RegistrationRepository registrationRepository;
    private final EventRepository eventRepository;
    private final EventService eventService;
    private final EventAccessService eventAccessService;
    private final UserRepository userRepository;
    private final UserService userService;
    private final ParticipantMapper participantMapper;

    @Transactional
    public RegistrationResponse register(String email, Long eventId) {
        User user = userService.getByEmail(email);
        Event event = eventRepository.findByIdForUpdate(eventId)
                .orElseThrow(() -> new EventNotFoundException("Event not found: " + eventId));
        eventAccessService.requireVisibleToUsers(event);
        if (event.getStatus() != EventStatus.PUBLISHED) {
            throw new BadRequestException("Registration is closed for event in status " + event.getStatus());
        }
        if (!event.getEndsAt().isAfter(Instant.now())) {
            throw new BadRequestException("Event has already ended");
        }

        Participant participant = findOrCreateForUser(user);
        Optional<Registration> existing = registrationRepository.findByEventIdAndParticipantId(eventId, participant.getId());
        if (existing.isPresent() && existing.get().getStatus().isActive()) {
            throw new ConflictException("You are already registered for this event");
        }
        requireCapacity(event);

        Registration registration = existing.orElseGet(() -> new Registration(event, participant, RegistrationSource.SELF));
        registration.setStatus(RegistrationStatus.REGISTERED);
        return participantMapper.toRegistrationResponse(registrationRepository.saveAndFlush(registration));
    }

    @Transactional
    public void cancel(String email, Long eventId) {
        Registration registration = getMyRegistrationEntity(email, eventId);
        if (registration.getStatus() == RegistrationStatus.CHECKED_IN) {
            throw new BadRequestException("Registration is already checked in and cannot be cancelled");
        }
        registration.setStatus(RegistrationStatus.CANCELLED);
    }

    public RegistrationResponse getMyRegistration(String email, Long eventId) {
        return participantMapper.toRegistrationResponse(getMyRegistrationEntity(email, eventId));
    }

    public PageResponse<RegistrationResponse> getMyRegistrations(String email, Pageable pageable) {
        User user = userService.getByEmail(email);
        return PageResponse.from(
                registrationRepository.findByParticipantUserId(user.getId(), pageable)
                        .map(participantMapper::toRegistrationResponse)
        );
    }

    public PageResponse<ParticipantResponse> list(Long eventId, RegistrationStatus status, String query,
                                                  Pageable pageable) {
        eventService.getEvent(eventId);
        return PageResponse.from(
                registrationRepository.findAll(RegistrationSpecifications.filter(eventId, status, query), pageable)
                        .map(participantMapper::toResponse)
        );
    }

    @Transactional
    public ParticipantResponse add(Long eventId, AddParticipantRequest request) {
        Event event = eventService.getEvent(eventId);
        eventAccessService.requireEditable(event);
        Participant participant = findOrCreate(request.email(), request.firstName(), request.lastName(),
                request.phone(), request.company());
        Optional<Registration> existing = registrationRepository.findByEventIdAndParticipantId(eventId, participant.getId());
        if (existing.isPresent() && existing.get().getStatus().isActive()) {
            throw new ConflictException("Participant " + participant.getEmail() + " is already registered");
        }
        Registration registration = existing.orElseGet(() -> new Registration(event, participant, RegistrationSource.ADMIN));
        registration.setStatus(RegistrationStatus.REGISTERED);
        return participantMapper.toResponse(registrationRepository.saveAndFlush(registration));
    }

    @Transactional
    public ParticipantResponse changeStatus(Long eventId, Long registrationId, ChangeRegistrationStatusRequest request) {
        Registration registration = getRegistration(eventId, registrationId);
        registration.setStatus(request.status());
        return participantMapper.toResponse(registrationRepository.saveAndFlush(registration));
    }

    @Transactional
    public void remove(Long eventId, Long registrationId) {
        registrationRepository.delete(getRegistration(eventId, registrationId));
        registrationRepository.flush();
    }

    public List<User> findActiveRecipients(Long eventId) {
        return registrationRepository.findRecipientUsers(eventId, ACTIVE_STATUSES);
    }

    public boolean isActiveParticipant(Long userId, Long eventId) {
        return registrationRepository.existsByEventIdAndParticipantUserIdAndStatusIn(eventId, userId, ACTIVE_STATUSES);
    }

    @Transactional
    public void linkUser(User user) {
        participantRepository.findByEmail(user.getEmail())
                .filter(participant -> participant.getUser() == null)
                .ifPresent(participant -> participant.setUser(user));
    }

    @Transactional
    public Participant findOrCreate(String email, String firstName, String lastName, String phone, String company) {
        String normalized = User.normalizeEmail(email);
        Participant participant = participantRepository.findByEmail(normalized).orElseGet(() -> {
            Participant created = new Participant();
            created.setEmail(normalized);
            created.setFirstName(firstName.trim());
            created.setLastName(lastName.trim());
            return created;
        });
        if (participant.getPhone() == null && phone != null) {
            participant.setPhone(phone.trim());
        }
        if (participant.getCompany() == null && company != null) {
            participant.setCompany(company.trim());
        }
        if (participant.getUser() == null) {
            userRepository.findByEmail(normalized)
                    .filter(user -> participantRepository.findByUserId(user.getId()).isEmpty())
                    .ifPresent(participant::setUser);
        }
        return participantRepository.save(participant);
    }

    private Participant findOrCreateForUser(User user) {
        return participantRepository.findByUserId(user.getId()).orElseGet(() -> {
            Participant participant = participantRepository.findByEmail(user.getEmail()).orElseGet(() -> {
                Participant created = new Participant();
                created.setEmail(user.getEmail());
                created.setFirstName(user.getFirstName());
                created.setLastName(user.getLastName());
                return created;
            });
            participant.setUser(user);
            return participantRepository.save(participant);
        });
    }

    private void requireCapacity(Event event) {
        if (event.getCapacity() != null
                && registrationRepository.countByEventIdAndStatusIn(event.getId(), ACTIVE_STATUSES) >= event.getCapacity()) {
            throw new ConflictException("Event is full");
        }
    }

    private Registration getMyRegistrationEntity(String email, Long eventId) {
        User user = userService.getByEmail(email);
        return registrationRepository.findByEventIdAndParticipantUserId(eventId, user.getId())
                .orElseThrow(() -> new RegistrationNotFoundException("You are not registered for event " + eventId));
    }

    private Registration getRegistration(Long eventId, Long registrationId) {
        return registrationRepository.findByIdAndEventId(registrationId, eventId)
                .orElseThrow(() -> new RegistrationNotFoundException("Registration not found: " + registrationId));
    }
}
