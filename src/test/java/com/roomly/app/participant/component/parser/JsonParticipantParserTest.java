package com.roomly.app.participant.component.parser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.roomly.app.common.exception.InvalidImportFileException;
import com.roomly.app.participant.dto.ParticipantImportRow;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class JsonParticipantParserTest {

    private final JsonParticipantParser parser = new JsonParticipantParser(JsonMapper.builder().build());

    @Test
    void parsesArrayWithCamelAndSnakeCaseKeys() {
        List<ParticipantImportRow> rows = parse("""
                [
                  {"email": "dave@example.com", "firstName": "Dave", "lastName": "Miller", "company": "Initech"},
                  {"email": " erin@example.com ", "first_name": "Erin", "last_name": "Lee", "phone": 421900}
                ]
                """);

        assertThat(rows).containsExactly(
                new ParticipantImportRow(1, "dave@example.com", "Dave", "Miller", null, "Initech"),
                new ParticipantImportRow(2, "erin@example.com", "Erin", "Lee", "421900", null));
    }

    @Test
    void acceptsWrapperObject() {
        List<ParticipantImportRow> rows = parse("""
                {"participants": [{"email": "a@x.com", "firstName": "A", "lastName": "B"}]}
                """);

        assertThat(rows).extracting(ParticipantImportRow::email).containsExactly("a@x.com");
    }

    @Test
    void treatsBlankAndNullValuesAsMissing() {
        List<ParticipantImportRow> rows = parse("""
                [{"email": "", "firstName": null, "lastName": "B"}]
                """);

        assertThat(rows.getFirst().email()).isNull();
        assertThat(rows.getFirst().firstName()).isNull();
    }

    @Test
    void rejectsInvalidJson() {
        assertThatThrownBy(() -> parse("[{\"email\": "))
                .isInstanceOf(InvalidImportFileException.class)
                .hasMessageStartingWith("Invalid JSON");
    }

    @Test
    void rejectsNonArrayRoot() {
        assertThatThrownBy(() -> parse("{\"email\": \"a@x.com\"}"))
                .isInstanceOf(InvalidImportFileException.class);
    }

    @Test
    void rejectsNonObjectElements() {
        assertThatThrownBy(() -> parse("[\"a@x.com\"]"))
                .isInstanceOf(InvalidImportFileException.class)
                .hasMessageContaining("Element 1");
    }

    @Test
    void supportsJsonFilesOnly() {
        assertThat(parser.supports("people.json", null)).isTrue();
        assertThat(parser.supports("upload", "application/json")).isTrue();
        assertThat(parser.supports("people.csv", "text/csv")).isFalse();
    }

    @Test
    void parsesBundledSampleFile() throws Exception {
        try (InputStream input = getClass().getResourceAsStream("/participants.json")) {
            assertThat(parser.parse(input)).hasSize(3);
        }
    }

    private List<ParticipantImportRow> parse(String content) {
        return parser.parse(new ByteArrayInputStream(content.getBytes(StandardCharsets.UTF_8)));
    }
}
