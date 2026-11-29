package com.roomly.app.user.dto;

import com.roomly.app.user.enums.UserRole;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record AdminUpdateUserRequest(
        @Size(max = 100) @Pattern(regexp = ".*\\S.*", message = "must not be blank") String firstName,
        @Size(max = 100) @Pattern(regexp = ".*\\S.*", message = "must not be blank") String lastName,
        UserRole role,
        Boolean enabled
) {
}
