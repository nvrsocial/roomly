package com.roomly.app.participant.component.parser;

import java.util.Locale;
import java.util.Map;
import java.util.Optional;

final class ParticipantFields {

    static final String EMAIL = "email";
    static final String FIRST_NAME = "firstName";
    static final String LAST_NAME = "lastName";
    static final String PHONE = "phone";
    static final String COMPANY = "company";

    private static final Map<String, String> ALIASES = Map.ofEntries(
            Map.entry("email", EMAIL),
            Map.entry("e-mail", EMAIL),
            Map.entry("mail", EMAIL),
            Map.entry("firstname", FIRST_NAME),
            Map.entry("first_name", FIRST_NAME),
            Map.entry("first name", FIRST_NAME),
            Map.entry("name", FIRST_NAME),
            Map.entry("lastname", LAST_NAME),
            Map.entry("last_name", LAST_NAME),
            Map.entry("last name", LAST_NAME),
            Map.entry("surname", LAST_NAME),
            Map.entry("phone", PHONE),
            Map.entry("phone_number", PHONE),
            Map.entry("company", COMPANY),
            Map.entry("organization", COMPANY),
            Map.entry("organisation", COMPANY)
    );

    private ParticipantFields() {
    }

    static Optional<String> canonical(String header) {
        if (header == null) {
            return Optional.empty();
        }
        return Optional.ofNullable(ALIASES.get(header.trim().toLowerCase(Locale.ROOT)));
    }

    static String clean(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
