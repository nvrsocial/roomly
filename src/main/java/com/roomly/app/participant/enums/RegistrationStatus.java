package com.roomly.app.participant.enums;

public enum RegistrationStatus {
    REGISTERED,
    CHECKED_IN,
    CANCELLED;

    public boolean isActive() {
        return this != CANCELLED;
    }
}
