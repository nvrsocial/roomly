package com.roomly.app.common.exception;

public class EmailOrPasswordNotFound extends RuntimeException {

    public EmailOrPasswordNotFound(String message) {
        super(message);
    }
}
