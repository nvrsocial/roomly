package com.roomly.app.participant.component.parser;

import com.roomly.app.common.exception.InvalidImportFileException;
import com.roomly.app.participant.dto.ParticipantImportRow;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class CsvParticipantParser implements ParticipantParser {

    @Override
    public boolean supports(String filename, String contentType) {
        return (filename != null && filename.toLowerCase(Locale.ROOT).endsWith(".csv"))
                || (contentType != null && contentType.toLowerCase(Locale.ROOT).contains("csv"));
    }

    @Override
    public List<ParticipantImportRow> parse(InputStream input) {
        List<List<String>> records = readRecords(input);
        if (records.isEmpty()) {
            throw new InvalidImportFileException("CSV file is empty");
        }

        List<String> header = records.getFirst();
        Map<String, Integer> columns = new HashMap<>();
        for (int i = 0; i < header.size(); i++) {
            int index = i;
            ParticipantFields.canonical(header.get(i)).ifPresent(field -> columns.putIfAbsent(field, index));
        }
        if (!columns.containsKey(ParticipantFields.EMAIL)) {
            throw new InvalidImportFileException("CSV header must contain an 'email' column");
        }

        List<ParticipantImportRow> rows = new ArrayList<>();
        for (int i = 1; i < records.size(); i++) {
            List<String> record = records.get(i);
            if (record.stream().allMatch(value -> value.isBlank())) {
                continue;
            }
            rows.add(new ParticipantImportRow(
                    i + 1,
                    value(record, columns, ParticipantFields.EMAIL),
                    value(record, columns, ParticipantFields.FIRST_NAME),
                    value(record, columns, ParticipantFields.LAST_NAME),
                    value(record, columns, ParticipantFields.PHONE),
                    value(record, columns, ParticipantFields.COMPANY)
            ));
        }
        return rows;
    }

    private static String value(List<String> record, Map<String, Integer> columns, String field) {
        Integer index = columns.get(field);
        if (index == null || index >= record.size()) {
            return null;
        }
        return ParticipantFields.clean(record.get(index));
    }

    private static List<List<String>> readRecords(InputStream input) {
        String content;
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8))) {
            content = reader.lines().reduce(new StringBuilder(), (sb, line) -> sb.append(line).append('\n'),
                    StringBuilder::append).toString();
        } catch (IOException e) {
            throw new InvalidImportFileException("Cannot read CSV file");
        }
        if (content.startsWith("﻿")) {
            content = content.substring(1);
        }
        char delimiter = detectDelimiter(content);

        List<List<String>> records = new ArrayList<>();
        List<String> current = new ArrayList<>();
        StringBuilder field = new StringBuilder();
        boolean inQuotes = false;
        for (int i = 0; i < content.length(); i++) {
            char c = content.charAt(i);
            if (inQuotes) {
                if (c == '"' && i + 1 < content.length() && content.charAt(i + 1) == '"') {
                    field.append('"');
                    i++;
                } else if (c == '"') {
                    inQuotes = false;
                } else {
                    field.append(c);
                }
            } else if (c == '"') {
                inQuotes = true;
            } else if (c == delimiter) {
                current.add(field.toString());
                field.setLength(0);
            } else if (c == '\n' || c == '\r') {
                if (c == '\r' && i + 1 < content.length() && content.charAt(i + 1) == '\n') {
                    i++;
                }
                current.add(field.toString());
                field.setLength(0);
                records.add(current);
                current = new ArrayList<>();
            } else {
                field.append(c);
            }
        }
        if (inQuotes) {
            throw new InvalidImportFileException("CSV file has an unterminated quoted value");
        }
        if (!field.isEmpty() || !current.isEmpty()) {
            current.add(field.toString());
            records.add(current);
        }
        return records;
    }

    private static char detectDelimiter(String content) {
        int end = content.indexOf('\n');
        String firstLine = end >= 0 ? content.substring(0, end) : content;
        long semicolons = firstLine.chars().filter(ch -> ch == ';').count();
        long commas = firstLine.chars().filter(ch -> ch == ',').count();
        return semicolons > commas ? ';' : ',';
    }
}
