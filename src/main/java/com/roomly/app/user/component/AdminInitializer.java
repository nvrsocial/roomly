package com.roomly.app.user.component;

import com.roomly.app.user.entity.User;
import com.roomly.app.user.enums.UserRole;
import com.roomly.app.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class AdminInitializer implements ApplicationRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.admin.email:}")
    private String adminEmail;

    @Value("${app.admin.password:}")
    private String adminPassword;

    @Override
    public void run(ApplicationArguments args) {
        if (adminEmail.isBlank() || adminPassword.isBlank() || userRepository.existsByRole(UserRole.ADMIN)) {
            return;
        }
        String email = User.normalizeEmail(adminEmail);
        if (userRepository.existsByEmail(email)) {
            log.warn("No ADMIN exists, but user {} already exists and was not promoted automatically", email);
            return;
        }
        User admin = new User();
        admin.setEmail(email);
        admin.setPasswordHash(passwordEncoder.encode(adminPassword));
        admin.setFirstName("Admin");
        admin.setLastName("Roomly");
        admin.setRole(UserRole.ADMIN);
        userRepository.save(admin);
        log.info("Initial admin {} created", email);
    }
}
