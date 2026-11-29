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

class CsvParticipantParserTest {

    private final CsvParticipantParser parser = new CsvParticipantParser();

    @Test
    void parsesSnakeCaseHeaderAndRowNumbers() {
        List<ParticipantImportRow> rows = parse("""
                email,first_name,last_name,phone,company
                alice@example.com,Alice,Smith,+421900,ACME
                bob@example.com,Bob,Jones,,
                """);

        assertThat(rows).hasSize(2);
        assertThat(rows.getFirst()).isEqualTo(
                new ParticipantImportRow(2, "alice@example.com", "Alice", "Smith", "+421900", "ACME"));
        assertThat(rows.get(1).rowNumber()).isEqualTo(3);
        assertThat(rows.get(1).phone()).isNull();
        assertThat(rows.get(1).company()).isNull();
    }

    @Test
    void handlesQuotedValuesWithDelimitersAndEscapedQuotes() {
        List<ParticipantImportRow> rows = parse(
                "email,firstName,lastName,company\n"
                        + "\"carol@example.com\",\"Carol \"\"CJ\"\"\",Brown,\"Big, Corp\"\n");

        assertThat(rows.getFirst().firstName()).isEqualTo("Carol \"CJ\"");
        assertThat(rows.getFirst().company()).isEqualTo("Big, Corp");
    }

    @Test
    void detectsSemicolonDelimiterAndHeaderAliases() {
        List<ParticipantImportRow> rows = parse("""
                E-mail;Name;Surname;Organization
                dave@example.com;Dave;Miller;Initech
                """);

        assertThat(rows.getFirst()).isEqualTo(
                new ParticipantImportRow(2, "dave@example.com", "Dave", "Miller", null, "Initech"));
    }

    @Test
    void ignoresBomBlankLinesAndWindowsLineEndings() {
        List<ParticipantImportRow> rows = parse("﻿email,first_name,last_name\r\na@x.com,A,B\r\n,,\r\n\r\nc@x.com,C,D");

        assertThat(rows).extracting(ParticipantImportRow::email).containsExactly("a@x.com", "c@x.com");
    }

    @Test
    void keepsInvalidRowsForValidationLater() {
        List<ParticipantImportRow> rows = parse("""
                email,first_name,last_name
                not-an-email,,Smith
                """);

        assertThat(rows.getFirst().email()).isEqualTo("not-an-email");
        assertThat(rows.getFirst().firstName()).isNull();
    }

    @Test
    void rejectsFileWithoutEmailColumn() {
        assertThatThrownBy(() -> parse("first_name,last_name\nA,B\n"))
                .isInstanceOf(InvalidImportFileException.class)
                .hasMessageContaining("email");
    }

    @Test
    void rejectsEmptyFile() {
        assertThatThrownBy(() -> parse("")).isInstanceOf(InvalidImportFileException.class);
    }

    @Test
    void rejectsUnterminatedQuote() {
        assertThatThrownBy(() -> parse("email,first_name\n\"a@x.com,A\n"))
                .isInstanceOf(InvalidImportFileException.class);
    }

    @Test
    void supportsCsvFilesOnly() {
        assertThat(parser.supports("people.CSV", null)).isTrue();
        assertThat(parser.supports("upload", "text/csv")).isTrue();
        assertThat(parser.supports("people.json", "application/json")).isFalse();
    }

    @Test
    void parsesBundledSampleFile() throws Exception {
        try (InputStream input = getClass().getResourceAsStream("/participants.csv")) {
            List<ParticipantImportRow> rows = parser.parse(input);
            assertThat(rows).hasSize(5);
            assertThat(rows.get(2).company()).isEqualTo("Big, Corp");
        }
    }

    private List<ParticipantImportRow> parse(String content) {
        return parser.parse(new ByteArrayInputStream(content.getBytes(StandardCharsets.UTF_8)));
    }
}
