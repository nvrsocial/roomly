package com.roomly.app.common.exception;

public class InvalidEventRequestException extends BadRequestException {

    public InvalidEventRequestException(String message) {
        super(message);
    }
}
