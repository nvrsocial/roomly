package com.roomly.app.meal.dto;

import com.roomly.app.meal.enums.MealType;
import java.time.Instant;
import java.time.LocalDate;

public record MealVoucherResponse(
        Long id,
        String code,
        MealType mealType,
        LocalDate mealDate,
        Long eventId,
        String eventTitle,
        Long registrationId,
        String participantName,
        boolean redeemed,
        Instant redeemedAt,
        Instant createdAt
) {
}
