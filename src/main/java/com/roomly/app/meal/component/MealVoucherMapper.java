package com.roomly.app.meal.component;

import com.roomly.app.event.entity.Event;
import com.roomly.app.meal.dto.MealVoucherResponse;
import com.roomly.app.meal.dto.ScanResponse;
import com.roomly.app.meal.entity.MealVoucher;
import com.roomly.app.participant.entity.Participant;
import com.roomly.app.participant.entity.Registration;
import org.springframework.stereotype.Component;

@Component
public class MealVoucherMapper {

    public MealVoucherResponse toResponse(MealVoucher voucher) {
        Registration registration = voucher.getRegistration();
        Event event = registration.getEvent();
        return new MealVoucherResponse(
                voucher.getId(),
                voucher.getCode(),
                voucher.getMealType(),
                voucher.getMealDate(),
                event.getId(),
                event.getTitle(),
                registration.getId(),
                registration.getParticipant().getFullName(),
                voucher.isRedeemed(),
                voucher.getRedeemedAt(),
                voucher.getCreatedAt()
        );
    }

    public ScanResponse toScanResponse(MealVoucher voucher) {
        Registration registration = voucher.getRegistration();
        Event event = registration.getEvent();
        Participant participant = registration.getParticipant();
        return new ScanResponse(
                voucher.getId(),
                voucher.getMealType(),
                voucher.getMealDate(),
                event.getId(),
                event.getTitle(),
                participant.getFullName(),
                participant.getEmail(),
                voucher.getRedeemedAt()
        );
    }
}
