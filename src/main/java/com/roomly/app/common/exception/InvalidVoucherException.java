package com.roomly.app.common.exception;

public class InvalidVoucherException extends BadRequestException {

    public InvalidVoucherException(String message) {
        super(message);
    }
}
