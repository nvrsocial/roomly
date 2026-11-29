package com.roomly.app.inbox.service;

import com.roomly.app.common.dto.PageResponse;
import com.roomly.app.common.exception.MessageNotFoundException;
import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.inbox.component.MessageMapper;
import com.roomly.app.inbox.dto.CategoryCount;
import com.roomly.app.inbox.dto.InboxMessageResponse;
import com.roomly.app.inbox.dto.UnreadCountResponse;
import com.roomly.app.inbox.dto.UpdateInboxItemRequest;
import com.roomly.app.inbox.entity.InboxItem;
import com.roomly.app.inbox.repository.InboxItemRepository;
import com.roomly.app.inbox.repository.InboxSpecifications;
import com.roomly.app.user.service.UserService;
import java.time.Instant;
import java.util.EnumMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class InboxService {

    private final InboxItemRepository inboxItemRepository;
    private final UserService userService;
    private final MessageMapper messageMapper;

    public PageResponse<InboxMessageResponse> list(String email, EventCategory category, Boolean unread,
                                                   Pageable pageable) {
        Long recipientId = currentUserId(email);
        return PageResponse.from(
                inboxItemRepository.findAll(InboxSpecifications.inbox(recipientId, category, unread), pageable)
                        .map(messageMapper::toInboxResponse)
        );
    }

    public InboxMessageResponse get(String email, Long itemId) {
        return messageMapper.toInboxResponse(getItem(email, itemId));
    }

    public UnreadCountResponse unreadCount(String email) {
        Map<EventCategory, Long> byCategory = new EnumMap<>(EventCategory.class);
        for (EventCategory category : EventCategory.values()) {
            byCategory.put(category, 0L);
        }
        for (CategoryCount count : inboxItemRepository.countUnreadByCategory(currentUserId(email))) {
            byCategory.put(count.category(), count.count());
        }
        long total = byCategory.values().stream().mapToLong(Long::longValue).sum();
        return new UnreadCountResponse(total, byCategory);
    }

    @Transactional
    public InboxMessageResponse update(String email, Long itemId, UpdateInboxItemRequest request) {
        InboxItem item = getItem(email, itemId);
        if (request.read() && item.getReadAt() == null) {
            item.setReadAt(Instant.now());
        } else if (!request.read()) {
            item.setReadAt(null);
        }
        return messageMapper.toInboxResponse(item);
    }

    @Transactional
    public void markAllRead(String email, EventCategory category) {
        Long recipientId = currentUserId(email);
        if (category == null) {
            inboxItemRepository.markAllRead(recipientId, Instant.now());
        } else {
            inboxItemRepository.markAllReadByCategory(recipientId, category, Instant.now());
        }
    }

    @Transactional
    public void delete(String email, Long itemId) {
        inboxItemRepository.delete(getItem(email, itemId));
    }

    private InboxItem getItem(String email, Long itemId) {
        return inboxItemRepository.findByIdAndRecipientId(itemId, currentUserId(email))
                .orElseThrow(() -> new MessageNotFoundException("Message not found: " + itemId));
    }

    private Long currentUserId(String email) {
        return userService.getByEmail(email).getId();
    }
}
