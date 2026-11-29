package com.roomly.app.inbox.dto;

public record RecipientStats(
        Long messageId,
        Long recipientCount,
        Long readCount
) {
}
