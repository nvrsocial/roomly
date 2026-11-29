package com.roomly.app.meal.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ScanRequest(
        @NotBlank @Size(max = 64) String code
) {
}
