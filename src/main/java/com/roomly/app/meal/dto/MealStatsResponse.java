package com.roomly.app.meal.dto;

import java.util.List;

public record MealStatsResponse(
        Long eventId,
        long totalIssued,
        long totalRedeemed,
        List<MealStat> meals
) {
}
