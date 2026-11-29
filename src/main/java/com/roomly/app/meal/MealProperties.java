package com.roomly.app.meal;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.meals")
public record MealProperties(Boolean enforceDate) {

    public MealProperties {
        enforceDate = enforceDate == null || enforceDate;
    }
}
