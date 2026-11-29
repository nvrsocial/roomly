package com.telekom.eventscape.notify;

import org.springframework.stereotype.Service;

@Service
public class NotificationService {
    public void notifyOrganizer(String eventId, String summary) {
        // Hook for Email (Mailpit/SMTP), Microsoft Teams webhook, or n8n workflow trigger
    }
}
