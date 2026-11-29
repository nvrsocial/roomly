package com.roomly.app.user.dto;

import com.roomly.app.user.enums.UserRole;
import java.time.Instant;

public record UserResponse(
        Long id,
        String email,
        String firstName,
        String lastName,
        UserRole role,
        boolean enabled,
        Instant createdAt,
        Instant updatedAt
) {
}
