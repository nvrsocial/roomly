package com.roomly.app.event.enums;

public enum EventStatus {
    DRAFT,
    PUBLISHED,
    CANCELLED,
    FINISHED;

    public boolean canTransitionTo(EventStatus target) {
        return switch (this) {
            case DRAFT -> target == PUBLISHED || target == CANCELLED;
            case PUBLISHED -> target == CANCELLED || target == FINISHED;
            case CANCELLED, FINISHED -> false;
        };
    }

    public boolean isTerminal() {
        return this == CANCELLED || this == FINISHED;
    }
}
