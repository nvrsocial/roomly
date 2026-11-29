package com.roomly.app.inbox.service;

import com.roomly.app.common.dto.PageResponse;
import com.roomly.app.common.exception.BadRequestException;
import com.roomly.app.common.exception.MessageNotFoundException;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.event.service.EventService;
import com.roomly.app.inbox.component.MessageMapper;
import com.roomly.app.inbox.dto.MessageResponse;
import com.roomly.app.inbox.dto.RecipientStats;
import com.roomly.app.inbox.dto.SendMessageRequest;
import com.roomly.app.inbox.dto.UpdateMessageRequest;
import com.roomly.app.inbox.entity.InboxItem;
import com.roomly.app.inbox.entity.Message;
import com.roomly.app.inbox.repository.InboxItemRepository;
import com.roomly.app.inbox.repository.InboxSpecifications;
import com.roomly.app.inbox.repository.MessageRepository;
import com.roomly.app.participant.service.ParticipantService;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.repository.UserRepository;
import com.roomly.app.user.service.UserService;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MessageService {

    private final MessageRepository messageRepository;
    private final InboxItemRepository inboxItemRepository;
    private final UserRepository userRepository;
    private final UserService userService;
    private final EventService eventService;
    private final MessageMapper messageMapper;
    private final ParticipantService participantService;

    public PageResponse<MessageResponse> search(Long eventId, EventCategory category, Pageable pageable) {
        Page<Message> page = messageRepository.findAll(InboxSpecifications.messages(eventId, category), pageable);
        Map<Long, RecipientStats> stats = statsFor(page.getContent().stream().map(Message::getId).toList());
        return PageResponse.from(page.map(message -> messageMapper.toResponse(message, stats.get(message.getId()))));
    }

    public MessageResponse getById(Long id) {
        Message message = getMessage(id);
        return messageMapper.toResponse(message, statsFor(List.of(id)).get(id));
    }

    @Transactional
    public MessageResponse send(SendMessageRequest request, String senderEmail) {
        Event event = eventService.getEvent(request.eventId());
        List<User> recipients = resolveRecipients(request, event);

        Message message = new Message();
        message.setEvent(event);
        message.setSender(userService.getByEmail(senderEmail));
        message.setCategory(event.getCategory());
        message.setSubject(request.subject().trim());
        message.setBody(request.body());
        messageRepository.save(message);

        inboxItemRepository.saveAll(recipients.stream().map(user -> new InboxItem(message, user)).toList());
        messageRepository.flush();

        RecipientStats stats = new RecipientStats(message.getId(), (long) recipients.size(), 0L);
        return messageMapper.toResponse(message, stats);
    }

    @Transactional
    public MessageResponse update(Long id, UpdateMessageRequest request) {
        Message message = getMessage(id);
        if (request.subject() != null) {
            message.setSubject(request.subject().trim());
        }
        if (request.body() != null) {
            message.setBody(request.body());
        }
        messageRepository.saveAndFlush(message);
        return messageMapper.toResponse(message, statsFor(List.of(id)).get(id));
    }

    @Transactional
    public void delete(Long id) {
        messageRepository.delete(getMessage(id));
        messageRepository.flush();
    }

    private List<User> resolveRecipients(SendMessageRequest request, Event event) {
        boolean hasRecipients = request.recipientIds() != null && !request.recipientIds().isEmpty();
        boolean broadcast = Boolean.TRUE.equals(request.broadcast());
        boolean toRegistered = Boolean.TRUE.equals(request.toRegistered());
        int modes = (hasRecipients ? 1 : 0) + (broadcast ? 1 : 0) + (toRegistered ? 1 : 0);
        if (modes != 1) {
            throw new BadRequestException("Specify exactly one of recipientIds, broadcast=true or toRegistered=true");
        }
        if (broadcast) {
            return requireAny(userRepository.findAllByEnabledTrue(), "There are no active users to send the message to");
        }
        if (toRegistered) {
            return requireAny(participantService.findActiveRecipients(event.getId()),
                    "No registered participants with a user account for this event");
        }
        Set<Long> ids = new LinkedHashSet<>(request.recipientIds());
        Map<Long, User> found = userRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        List<Long> missing = ids.stream().filter(id -> !found.containsKey(id)).toList();
        if (!missing.isEmpty()) {
            throw new BadRequestException("Unknown recipient ids: " + missing);
        }
        return ids.stream().map(found::get).toList();
    }

    private static List<User> requireAny(List<User> users, String message) {
        if (users.isEmpty()) {
            throw new BadRequestException(message);
        }
        return users;
    }

    private Map<Long, RecipientStats> statsFor(List<Long> messageIds) {
        if (messageIds.isEmpty()) {
            return Map.of();
        }
        return inboxItemRepository.findRecipientStats(messageIds).stream()
                .collect(Collectors.toMap(RecipientStats::messageId, Function.identity()));
    }

    private Message getMessage(Long id) {
        return messageRepository.findById(id)
                .orElseThrow(() -> new MessageNotFoundException("Message not found: " + id));
    }
}
