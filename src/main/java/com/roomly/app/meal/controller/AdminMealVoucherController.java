package com.roomly.app.meal.controller;

import com.roomly.app.common.dto.PageResponse;
import com.roomly.app.meal.dto.IssueVouchersRequest;
import com.roomly.app.meal.dto.IssueVouchersResponse;
import com.roomly.app.meal.dto.MealStatsResponse;
import com.roomly.app.meal.dto.MealVoucherResponse;
import com.roomly.app.meal.dto.ScanRequest;
import com.roomly.app.meal.dto.ScanResponse;
import com.roomly.app.meal.enums.MealType;
import com.roomly.app.meal.service.MealVoucherService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminMealVoucherController {

    private final MealVoucherService mealVoucherService;

    @PostMapping("/events/{eventId}/meal-vouchers")
    @ResponseStatus(HttpStatus.CREATED)
    public IssueVouchersResponse issue(@PathVariable Long eventId, @Valid @RequestBody IssueVouchersRequest request) {
        return mealVoucherService.issue(eventId, request);
    }

    @GetMapping("/events/{eventId}/meal-vouchers")
    public PageResponse<MealVoucherResponse> list(
            @PathVariable Long eventId,
            @RequestParam(required = false) MealType mealType,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate mealDate,
            @RequestParam(required = false) Boolean redeemed,
            @PageableDefault(size = 50, sort = "id", direction = Sort.Direction.ASC) Pageable pageable) {
        return mealVoucherService.list(eventId, mealType, mealDate, redeemed, pageable);
    }

    @GetMapping("/events/{eventId}/meal-vouchers/stats")
    public MealStatsResponse stats(@PathVariable Long eventId) {
        return mealVoucherService.stats(eventId);
    }

    @PostMapping("/meal-vouchers/scan")
    public ScanResponse scan(@Valid @RequestBody ScanRequest request, Authentication authentication) {
        return mealVoucherService.scan(request.code(), authentication.getName());
    }

    @GetMapping(path = "/meal-vouchers/{id}/qr", produces = MediaType.IMAGE_PNG_VALUE)
    public byte[] qr(@PathVariable Long id) {
        return mealVoucherService.voucherQr(id);
    }

    @DeleteMapping("/meal-vouchers/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        mealVoucherService.delete(id);
    }
}
