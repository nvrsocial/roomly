package com.roomly.app.meal.service;

import com.roomly.app.common.dto.PageResponse;
import com.roomly.app.common.exception.InvalidVoucherException;
import com.roomly.app.common.exception.MealVoucherNotFoundException;
import com.roomly.app.common.exception.VoucherAlreadyRedeemedException;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventStatus;
import com.roomly.app.event.service.EventAccessService;
import com.roomly.app.event.service.EventService;
import com.roomly.app.meal.MealProperties;
import com.roomly.app.meal.component.MealVoucherMapper;
import com.roomly.app.meal.component.QrCodeGenerator;
import com.roomly.app.meal.dto.IssueVouchersRequest;
import com.roomly.app.meal.dto.IssueVouchersResponse;
import com.roomly.app.meal.dto.MealStat;
import com.roomly.app.meal.dto.MealStatsResponse;
import com.roomly.app.meal.dto.MealVoucherResponse;
import com.roomly.app.meal.dto.ScanResponse;
import com.roomly.app.meal.entity.MealVoucher;
import com.roomly.app.meal.enums.MealType;
import com.roomly.app.meal.repository.MealVoucherRepository;
import com.roomly.app.meal.repository.MealVoucherSpecifications;
import com.roomly.app.participant.entity.Registration;
import com.roomly.app.participant.repository.RegistrationRepository;
import com.roomly.app.participant.service.ParticipantService;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.service.UserService;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Base64;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MealVoucherService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final MealVoucherRepository mealVoucherRepository;
    private final RegistrationRepository registrationRepository;
    private final EventService eventService;
    private final EventAccessService eventAccessService;
    private final UserService userService;
    private final MealVoucherMapper mealVoucherMapper;
    private final QrCodeGenerator qrCodeGenerator;
    private final MealProperties mealProperties;
    private final Clock clock;

    @Transactional
    public IssueVouchersResponse issue(Long eventId, IssueVouchersRequest request) {
        Event event = eventService.getEvent(eventId);
        eventAccessService.requireEditable(event);
        List<Registration> registrations =
                registrationRepository.findAllByEventIdAndStatusIn(eventId, ParticipantService.ACTIVE_STATUSES);
        Set<Long> alreadyIssued =
                mealVoucherRepository.findRegistrationIdsWithVoucher(eventId, request.mealType(), request.mealDate());

        List<MealVoucher> vouchers = registrations.stream()
                .filter(registration -> !alreadyIssued.contains(registration.getId()))
                .map(registration -> new MealVoucher(registration, request.mealType(), request.mealDate(), newCode()))
                .toList();
        mealVoucherRepository.saveAllAndFlush(vouchers);
        return new IssueVouchersResponse(vouchers.size(), registrations.size() - vouchers.size());
    }

    public PageResponse<MealVoucherResponse> list(Long eventId, MealType mealType, LocalDate mealDate,
                                                  Boolean redeemed, Pageable pageable) {
        eventService.getEvent(eventId);
        return PageResponse.from(
                mealVoucherRepository.findAll(
                                MealVoucherSpecifications.forEvent(eventId, mealType, mealDate, redeemed), pageable)
                        .map(mealVoucherMapper::toResponse)
        );
    }

    public MealStatsResponse stats(Long eventId) {
        eventService.getEvent(eventId);
        List<MealStat> meals = mealVoucherRepository.findStats(eventId);
        long issued = meals.stream().mapToLong(MealStat::issued).sum();
        long redeemed = meals.stream().mapToLong(MealStat::redeemed).sum();
        return new MealStatsResponse(eventId, issued, redeemed, meals);
    }

    @Transactional(noRollbackFor = {InvalidVoucherException.class, VoucherAlreadyRedeemedException.class})
    public ScanResponse scan(String code, String scannerEmail) {
        MealVoucher voucher = mealVoucherRepository.findByCode(code.trim())
                .orElseThrow(() -> new InvalidVoucherException("Unknown voucher code"));
        Registration registration = voucher.getRegistration();

        if (!registration.getStatus().isActive()) {
            throw new InvalidVoucherException("Registration for this voucher is cancelled");
        }
        if (registration.getEvent().getStatus() == EventStatus.CANCELLED) {
            throw new InvalidVoucherException("Event is cancelled");
        }
        if (mealProperties.enforceDate() && !voucher.getMealDate().equals(LocalDate.now(clock))) {
            throw new InvalidVoucherException("Voucher is valid only on " + voucher.getMealDate());
        }
        if (voucher.isRedeemed()) {
            throw alreadyRedeemed(voucher.getRedeemedAt());
        }

        User scanner = userService.getByEmail(scannerEmail);
        Instant now = clock.instant();
        if (mealVoucherRepository.redeem(voucher.getId(), now, scanner) == 0) {
            throw alreadyRedeemed(null);
        }
        MealVoucher redeemed = mealVoucherRepository.findWithDetailsById(voucher.getId()).orElseThrow();
        return mealVoucherMapper.toScanResponse(redeemed);
    }

    @Transactional
    public void delete(Long voucherId) {
        mealVoucherRepository.delete(getVoucher(voucherId));
        mealVoucherRepository.flush();
    }

    public List<MealVoucherResponse> myVouchers(String email, Long eventId) {
        User user = userService.getByEmail(email);
        return mealVoucherRepository.findAll(MealVoucherSpecifications.forUser(user.getId(), eventId), Pageable.unpaged())
                .map(mealVoucherMapper::toResponse)
                .getContent();
    }

    public byte[] myVoucherQr(String email, Long voucherId) {
        User user = userService.getByEmail(email);
        MealVoucher voucher = mealVoucherRepository.findByIdAndRegistrationParticipantUserId(voucherId, user.getId())
                .orElseThrow(() -> new MealVoucherNotFoundException("Meal voucher not found: " + voucherId));
        return qrCodeGenerator.toPng(voucher.getCode(), QrCodeGenerator.DEFAULT_SIZE);
    }

    public byte[] voucherQr(Long voucherId) {
        return qrCodeGenerator.toPng(getVoucher(voucherId).getCode(), QrCodeGenerator.DEFAULT_SIZE);
    }

    private MealVoucher getVoucher(Long voucherId) {
        return mealVoucherRepository.findWithDetailsById(voucherId)
                .orElseThrow(() -> new MealVoucherNotFoundException("Meal voucher not found: " + voucherId));
    }

    private static VoucherAlreadyRedeemedException alreadyRedeemed(Instant redeemedAt) {
        return new VoucherAlreadyRedeemedException(
                redeemedAt != null ? "Voucher was already redeemed at " + redeemedAt : "Voucher was already redeemed");
    }

    private static String newCode() {
        byte[] bytes = new byte[24];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
