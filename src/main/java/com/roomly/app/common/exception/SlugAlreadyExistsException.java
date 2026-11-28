package com.roomly.app.common.exception;

public class SlugAlreadyExistsException extends ConflictException {

    public SlugAlreadyExistsException(String message) {
        super(message);
    }
}
