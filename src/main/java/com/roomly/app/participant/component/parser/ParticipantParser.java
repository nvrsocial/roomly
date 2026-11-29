package com.roomly.app.participant.component.parser;

import com.roomly.app.participant.dto.ParticipantImportRow;
import java.io.InputStream;
import java.util.List;

public interface ParticipantParser {

    boolean supports(String filename, String contentType);

    List<ParticipantImportRow> parse(InputStream input);
}
