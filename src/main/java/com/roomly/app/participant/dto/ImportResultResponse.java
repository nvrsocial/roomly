package com.roomly.app.participant.dto;

import java.util.List;

public record ImportResultResponse(
        int totalRows,
        int imported,
        int alreadyRegistered,
        List<ImportError> errors
) {
}
