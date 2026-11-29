package com.roomly.app.meal.dto;

import com.roomly.app.meal.enums.MealType;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

public record IssueVouchersRequest(
        @NotNull MealType mealType,
        @NotNull LocalDate mealDate
) {
}
