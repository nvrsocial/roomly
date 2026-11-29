package com.roomly.app.meal.controller;

import com.roomly.app.meal.dto.MealVoucherResponse;
import com.roomly.app.meal.service.MealVoucherService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users/me/meal-vouchers")
@RequiredArgsConstructor
public class MealVoucherController {

    private final MealVoucherService mealVoucherService;

    @GetMapping
    public List<MealVoucherResponse> myVouchers(Authentication authentication,
                                                @RequestParam(required = false) Long eventId) {
        return mealVoucherService.myVouchers(authentication.getName(), eventId);
    }

    @GetMapping(path = "/{id}/qr", produces = MediaType.IMAGE_PNG_VALUE)
    public byte[] myVoucherQr(Authentication authentication, @PathVariable Long id) {
        return mealVoucherService.myVoucherQr(authentication.getName(), id);
    }
}
