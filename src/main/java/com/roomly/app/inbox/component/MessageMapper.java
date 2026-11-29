package com.roomly.app.inbox.component;

import com.roomly.app.event.entity.Event;
import com.roomly.app.inbox.dto.InboxMessageResponse;
import com.roomly.app.inbox.dto.MessageResponse;
import com.roomly.app.inbox.dto.RecipientStats;
import com.roomly.app.inbox.entity.InboxItem;
import com.roomly.app.inbox.entity.Message;
import com.roomly.app.user.entity.User;
import org.springframework.stereotype.Component;

@Component
public class MessageMapper {

    public MessageResponse toResponse(Message message, RecipientStats stats) {
        Event event = message.getEvent();
        User sender = message.getSender();
        return new MessageResponse(
                message.getId(),
                event != null ? event.getId() : null,
                event != null ? event.getTitle() : null,
                message.getCategory(),
                message.getSubject(),
                message.getBody(),
                sender != null ? sender.getId() : null,
                sender != null ? sender.getFullName() : null,
                stats != null ? stats.recipientCount() : 0,
                stats != null ? stats.readCount() : 0,
                message.getCreatedAt(),
                message.getUpdatedAt()
        );
    }

    public InboxMessageResponse toInboxResponse(InboxItem item) {
        Message message = item.getMessage();
        Event event = message.getEvent();
        User sender = message.getSender();
        return new InboxMessageResponse(
                item.getId(),
                message.getId(),
                message.getCategory(),
                message.getSubject(),
                message.getBody(),
                event != null ? event.getId() : null,
                event != null ? event.getTitle() : null,
                sender != null ? sender.getFullName() : null,
                item.isRead(),
                item.getReadAt(),
                item.getCreatedAt()
        );
    }
}
