package com.roomly.app.meal.dto;

public record IssueVouchersResponse(
        int issued,
        int alreadyIssued
) {
}
