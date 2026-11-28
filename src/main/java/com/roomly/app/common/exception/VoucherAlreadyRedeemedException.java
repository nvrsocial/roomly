package com.roomly.app.common.exception;

public class VoucherAlreadyRedeemedException extends ConflictException {

    public VoucherAlreadyRedeemedException(String message) {
        super(message);
    }
}
