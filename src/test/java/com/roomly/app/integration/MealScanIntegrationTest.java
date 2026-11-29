package com.roomly.app.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.roomly.app.event.entity.Event;
import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.event.enums.EventStatus;
import com.roomly.app.support.IntegrationTestBase;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.enums.UserRole;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class MealScanIntegrationTest extends IntegrationTestBase {

    @Autowired
    private Clock clock;

    private User admin;
    private User anna;
    private Event event;
    private LocalDate today;

    @BeforeEach
    void setUp() throws Exception {
        admin = createUser("admin@x.com", UserRole.ADMIN);
        anna = createUser("anna@x.com", UserRole.USER);
        event = createEvent("Offsite", EventCategory.INTERNAL, EventStatus.PUBLISHED);
        today = LocalDate.now(clock);

        mockMvc.perform(post("/api/events/{id}/registration", event.getId())
                        .header(HttpHeaders.AUTHORIZATION, bearer(anna)))
                .andExpect(status().isCreated());
    }

    @Test
    void voucherCanBeRedeemedExactlyOnce() throws Exception {
        issue("LUNCH", today).andExpect(jsonPath("$.issued").value(1));
        String code = myVoucherCode();

        scan(code, admin)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.participantEmail").value("anna@x.com"))
                .andExpect(jsonPath("$.mealType").value("LUNCH"))
                .andExpect(jsonPath("$.redeemedAt").isNotEmpty());

        scan(code, admin)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.startsWith("Voucher was already redeemed")));

        mockMvc.perform(get("/api/admin/events/{id}/meal-vouchers/stats", event.getId())
                        .header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalIssued").value(1))
                .andExpect(jsonPath("$.totalRedeemed").value(1));
    }

    @Test
    void issuingTwiceDoesNotDuplicateVouchers() throws Exception {
        issue("DINNER", today).andExpect(jsonPath("$.issued").value(1));
        issue("DINNER", today)
                .andExpect(jsonPath("$.issued").value(0))
                .andExpect(jsonPath("$.alreadyIssued").value(1));
    }

    @Test
    void unknownCodeIsRejected() throws Exception {
        scan("does-not-exist", admin)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Unknown voucher code"));
    }

    @Test
    void voucherForAnotherDayIsRejected() throws Exception {
        issue("BREAKFAST", today.plusDays(1));

        scan(myVoucherCode(), admin)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Voucher is valid only on " + today.plusDays(1)));
    }

    @Test
    void voucherOfCancelledRegistrationIsRejected() throws Exception {
        issue("LUNCH", today);
        String code = myVoucherCode();
        mockMvc.perform(delete("/api/events/{id}/registration", event.getId())
                        .header(HttpHeaders.AUTHORIZATION, bearer(anna)))
                .andExpect(status().isNoContent());

        scan(code, admin).andExpect(status().isBadRequest());
    }

    @Test
    void onlyAdminsCanScan() throws Exception {
        issue("LUNCH", today);

        scan(myVoucherCode(), anna).andExpect(status().isForbidden());
    }

    @Test
    void ownerGetsPngQrCode() throws Exception {
        issue("LUNCH", today);
        long voucherId = body(mockMvc.perform(get("/api/users/me/meal-vouchers")
                        .header(HttpHeaders.AUTHORIZATION, bearer(anna)))
                .andReturn()).get(0).get("id").asLong();

        byte[] png = mockMvc.perform(get("/api/users/me/meal-vouchers/{id}/qr", voucherId)
                        .header(HttpHeaders.AUTHORIZATION, bearer(anna)))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(png).startsWith(0x89, 'P', 'N', 'G');

        User bob = createUser("bob@x.com", UserRole.USER);
        mockMvc.perform(get("/api/users/me/meal-vouchers/{id}/qr", voucherId)
                        .header(HttpHeaders.AUTHORIZATION, bearer(bob)))
                .andExpect(status().isNotFound());
    }

    private ResultActions issue(String mealType, LocalDate date) throws Exception {
        return mockMvc.perform(post("/api/admin/events/{id}/meal-vouchers", event.getId())
                        .header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("mealType", mealType, "mealDate", date.toString()))))
                .andExpect(status().isCreated());
    }

    private ResultActions scan(String code, User actor) throws Exception {
        return mockMvc.perform(post("/api/admin/meal-vouchers/scan")
                .header(HttpHeaders.AUTHORIZATION, bearer(actor))
                .contentType(MediaType.APPLICATION_JSON)
                .content(toJson(Map.of("code", code))));
    }

    private String myVoucherCode() throws Exception {
        return body(mockMvc.perform(get("/api/users/me/meal-vouchers")
                        .header(HttpHeaders.AUTHORIZATION, bearer(anna)))
                .andExpect(status().isOk())
                .andReturn()).get(0).get("code").asString();
    }
}
