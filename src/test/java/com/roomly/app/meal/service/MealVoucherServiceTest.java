package com.roomly.app.meal.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.roomly.app.common.exception.InvalidEventRequestException;
import com.roomly.app.common.exception.InvalidVoucherException;
import com.roomly.app.common.exception.VoucherAlreadyRedeemedException;
import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.event.enums.EventStatus;
import com.roomly.app.event.service.EventAccessService;
import com.roomly.app.event.service.EventService;
import com.roomly.app.meal.MealProperties;
import com.roomly.app.meal.component.MealVoucherMapper;
import com.roomly.app.meal.component.QrCodeGenerator;
import com.roomly.app.meal.dto.IssueVouchersRequest;
import com.roomly.app.meal.dto.IssueVouchersResponse;
import com.roomly.app.meal.dto.ScanResponse;
import com.roomly.app.meal.entity.MealVoucher;
import com.roomly.app.meal.enums.MealType;
import com.roomly.app.meal.repository.MealVoucherRepository;
import com.roomly.app.participant.entity.Registration;
import com.roomly.app.participant.enums.RegistrationStatus;
import com.roomly.app.participant.repository.RegistrationRepository;
import com.roomly.app.support.TestEntities;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.enums.UserRole;
import com.roomly.app.user.service.UserService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class MealVoucherServiceTest {

    private static final Instant NOW = Instant.parse("2030-01-10T12:00:00Z");
    private static final LocalDate TODAY = LocalDate.of(2030, 1, 10);
    private static final String CODE = "voucher-code";

    @Mock
    private MealVoucherRepository mealVoucherRepository;

    @Mock
    private RegistrationRepository registrationRepository;

    @Mock
    private EventService eventService;

    @Mock
    private UserService userService;

    private final Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
    private Event event;
    private Registration registration;
    private User scanner;

    @BeforeEach
    void setUp() {
        event = TestEntities.event(1L, EventCategory.INTERNAL, EventStatus.PUBLISHED);
        registration = TestEntities.registration(10L, event,
                TestEntities.participant(20L, "anna@x.com", null), RegistrationStatus.REGISTERED);
        scanner = TestEntities.user(5L, "admin@x.com", UserRole.ADMIN);
    }

    @Test
    void scanRedeemsValidVoucher() {
        MealVoucher voucher = voucher(TODAY);
        when(mealVoucherRepository.findByCode(CODE)).thenReturn(Optional.of(voucher));
        when(userService.getByEmail("admin@x.com")).thenReturn(scanner);
        when(mealVoucherRepository.redeem(1L, NOW, scanner)).thenReturn(1);
        MealVoucher redeemed = voucher(TODAY);
        redeemed.setRedeemedAt(NOW);
        when(mealVoucherRepository.findWithDetailsById(1L)).thenReturn(Optional.of(redeemed));

        ScanResponse response = service(true).scan("  " + CODE + " ", "admin@x.com");

        assertThat(response.redeemedAt()).isEqualTo(NOW);
        assertThat(response.participantEmail()).isEqualTo("anna@x.com");
        assertThat(response.mealType()).isEqualTo(MealType.LUNCH);
    }

    @Test
    void scanRejectsAlreadyRedeemedVoucher() {
        MealVoucher voucher = voucher(TODAY);
        voucher.setRedeemedAt(NOW.minusSeconds(600));
        when(mealVoucherRepository.findByCode(CODE)).thenReturn(Optional.of(voucher));

        assertThatThrownBy(() -> service(true).scan(CODE, "admin@x.com"))
                .isInstanceOf(VoucherAlreadyRedeemedException.class)
                .hasMessageContaining("already redeemed");
        verify(mealVoucherRepository, never()).redeem(anyLong(), any(), any());
    }

    @Test
    void scanTreatsConcurrentRedemptionAsAlreadyRedeemed() {
        when(mealVoucherRepository.findByCode(CODE)).thenReturn(Optional.of(voucher(TODAY)));
        when(userService.getByEmail("admin@x.com")).thenReturn(scanner);
        when(mealVoucherRepository.redeem(1L, NOW, scanner)).thenReturn(0);

        assertThatThrownBy(() -> service(true).scan(CODE, "admin@x.com"))
                .isInstanceOf(VoucherAlreadyRedeemedException.class);
    }

    @Test
    void scanRejectsUnknownCode() {
        when(mealVoucherRepository.findByCode("missing")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service(true).scan("missing", "admin@x.com"))
                .isInstanceOf(InvalidVoucherException.class)
                .hasMessage("Unknown voucher code");
    }

    @Test
    void scanRejectsCancelledRegistration() {
        registration.setStatus(RegistrationStatus.CANCELLED);
        when(mealVoucherRepository.findByCode(CODE)).thenReturn(Optional.of(voucher(TODAY)));

        assertThatThrownBy(() -> service(true).scan(CODE, "admin@x.com"))
                .isInstanceOf(InvalidVoucherException.class)
                .hasMessageContaining("cancelled");
    }

    @Test
    void scanRejectsCancelledEvent() {
        event.setStatus(EventStatus.CANCELLED);
        when(mealVoucherRepository.findByCode(CODE)).thenReturn(Optional.of(voucher(TODAY)));

        assertThatThrownBy(() -> service(true).scan(CODE, "admin@x.com"))
                .isInstanceOf(InvalidVoucherException.class)
                .hasMessage("Event is cancelled");
    }

    @Test
    void scanRejectsVoucherForAnotherDayWhenDateIsEnforced() {
        when(mealVoucherRepository.findByCode(CODE)).thenReturn(Optional.of(voucher(TODAY.plusDays(1))));

        assertThatThrownBy(() -> service(true).scan(CODE, "admin@x.com"))
                .isInstanceOf(InvalidVoucherException.class)
                .hasMessageContaining("2030-01-11");
    }

    @Test
    void scanAcceptsVoucherForAnotherDayWhenDateIsNotEnforced() {
        when(mealVoucherRepository.findByCode(CODE)).thenReturn(Optional.of(voucher(TODAY.plusDays(1))));
        when(userService.getByEmail("admin@x.com")).thenReturn(scanner);
        when(mealVoucherRepository.redeem(1L, NOW, scanner)).thenReturn(1);
        when(mealVoucherRepository.findWithDetailsById(1L)).thenReturn(Optional.of(voucher(TODAY.plusDays(1))));

        assertThat(service(false).scan(CODE, "admin@x.com").voucherId()).isEqualTo(1L);
    }

    @Test
    @SuppressWarnings("unchecked")
    void issueSkipsRegistrationsThatAlreadyHaveAVoucher() {
        Registration second = TestEntities.registration(11L, event,
                TestEntities.participant(21L, "b@x.com", null), RegistrationStatus.CHECKED_IN);
        Registration third = TestEntities.registration(12L, event,
                TestEntities.participant(22L, "c@x.com", null), RegistrationStatus.REGISTERED);
        when(eventService.getEvent(1L)).thenReturn(event);
        when(registrationRepository.findAllByEventIdAndStatusIn(eq(1L), any()))
                .thenReturn(List.of(registration, second, third));
        when(mealVoucherRepository.findRegistrationIdsWithVoucher(1L, MealType.LUNCH, TODAY)).thenReturn(Set.of(11L));

        IssueVouchersResponse response = service(true).issue(1L, new IssueVouchersRequest(MealType.LUNCH, TODAY));

        assertThat(response.issued()).isEqualTo(2);
        assertThat(response.alreadyIssued()).isEqualTo(1);
        ArgumentCaptor<List<MealVoucher>> saved = ArgumentCaptor.forClass(List.class);
        verify(mealVoucherRepository).saveAllAndFlush(saved.capture());
        assertThat(saved.getValue()).extracting(voucher -> voucher.getRegistration().getId()).containsExactly(10L, 12L);
        assertThat(saved.getValue()).extracting(MealVoucher::getCode).doesNotHaveDuplicates()
                .allSatisfy(code -> assertThat(code).hasSize(32).matches("[A-Za-z0-9_-]+"));
    }

    @Test
    void issueRejectsFinishedEvent() {
        when(eventService.getEvent(1L)).thenReturn(TestEntities.event(1L, EventCategory.INTERNAL, EventStatus.FINISHED));

        assertThatThrownBy(() -> service(true).issue(1L, new IssueVouchersRequest(MealType.LUNCH, TODAY)))
                .isInstanceOf(InvalidEventRequestException.class);
    }

    private MealVoucherService service(boolean enforceDate) {
        return new MealVoucherService(mealVoucherRepository, registrationRepository, eventService,
                new EventAccessService(), userService, new MealVoucherMapper(), new QrCodeGenerator(),
                new MealProperties(enforceDate), clock);
    }

    private MealVoucher voucher(LocalDate date) {
        return TestEntities.voucher(1L, registration, MealType.LUNCH, date, CODE);
    }
}
