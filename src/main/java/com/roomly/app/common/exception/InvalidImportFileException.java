package com.roomly.app.common.exception;

public class InvalidImportFileException extends BadRequestException {

    public InvalidImportFileException(String message) {
        super(message);
    }
}
