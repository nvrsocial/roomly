package com.roomly.app.participant.component.parser;

import com.roomly.app.common.exception.InvalidImportFileException;
import com.roomly.app.participant.dto.ParticipantImportRow;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@Component
@RequiredArgsConstructor
public class JsonParticipantParser implements ParticipantParser {

    private final JsonMapper jsonMapper;

    @Override
    public boolean supports(String filename, String contentType) {
        return (filename != null && filename.toLowerCase(Locale.ROOT).endsWith(".json"))
                || (contentType != null && contentType.toLowerCase(Locale.ROOT).contains("json"));
    }

    @Override
    public List<ParticipantImportRow> parse(InputStream input) {
        JsonNode root;
        try {
            root = jsonMapper.readTree(input);
        } catch (JacksonException e) {
            throw new InvalidImportFileException("Invalid JSON: " + e.getOriginalMessage());
        }
        if (root != null && root.isObject() && root.has("participants")) {
            root = root.get("participants");
        }
        if (root == null || !root.isArray()) {
            throw new InvalidImportFileException("JSON must be an array of participants or {\"participants\": [...]}");
        }

        List<ParticipantImportRow> rows = new ArrayList<>();
        int index = 0;
        for (JsonNode node : root) {
            index++;
            if (!node.isObject()) {
                throw new InvalidImportFileException("Element " + index + " is not a JSON object");
            }
            Map<String, String> fields = new HashMap<>();
            for (Map.Entry<String, JsonNode> property : node.properties()) {
                JsonNode value = property.getValue();
                if (value.isValueNode() && !value.isNull()) {
                    ParticipantFields.canonical(property.getKey())
                            .ifPresent(field -> fields.putIfAbsent(field, ParticipantFields.clean(value.asString())));
                }
            }
            rows.add(new ParticipantImportRow(
                    index,
                    fields.get(ParticipantFields.EMAIL),
                    fields.get(ParticipantFields.FIRST_NAME),
                    fields.get(ParticipantFields.LAST_NAME),
                    fields.get(ParticipantFields.PHONE),
                    fields.get(ParticipantFields.COMPANY)
            ));
        }
        return rows;
    }
}
