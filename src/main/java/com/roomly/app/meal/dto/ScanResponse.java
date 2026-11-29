package com.roomly.app.meal.dto;

import com.roomly.app.meal.enums.MealType;
import java.time.Instant;
import java.time.LocalDate;

public record ScanResponse(
        Long voucherId,
        MealType mealType,
        LocalDate mealDate,
        Long eventId,
        String eventTitle,
        String participantName,
        String participantEmail,
        Instant redeemedAt
) {
}
