package com.roomly.app.meal.dto;

import com.roomly.app.meal.enums.MealType;
import java.time.LocalDate;

public record MealStat(
        MealType mealType,
        LocalDate mealDate,
        Long issued,
        Long redeemed
) {
}
