package com.roomly.app.participant.dto;

public record ImportError(
        int row,
        String email,
        String message
) {
}
