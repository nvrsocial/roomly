package com.roomly.app.auth.service;

import com.roomly.app.auth.dto.LoginRequest;
import com.roomly.app.auth.dto.LoginResponse;
import com.roomly.app.auth.dto.RegisterRequest;
import com.roomly.app.common.exception.EmailOrPasswordNotFound;
import com.roomly.app.common.exception.ForbiddenException;
import com.roomly.app.common.exception.UserAlreadyExistsException;
import com.roomly.app.participant.service.ParticipantService;
import com.roomly.app.security.JwtService;
import com.roomly.app.user.component.UserMapper;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.enums.UserRole;
import com.roomly.app.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuthService {

    private static final String TOKEN_TYPE = "Bearer";

    private final UserRepository userRepository;
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final ParticipantService participantService;

    @Transactional
    public LoginResponse register(RegisterRequest request) {
        String email = User.normalizeEmail(request.email());
        if (userRepository.existsByEmail(email)) {
            throw new UserAlreadyExistsException("User with email " + email + " already exists");
        }
        User user = new User();
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setFirstName(request.firstName().trim());
        user.setLastName(request.lastName().trim());
        user.setRole(UserRole.USER);
        User saved = userRepository.saveAndFlush(user);
        participantService.linkUser(saved);
        return toLoginResponse(saved);
    }

    @Transactional(readOnly = true)
    public LoginResponse login(LoginRequest request) {
        User user = userRepository.findByEmail(User.normalizeEmail(request.email()))
                .filter(found -> passwordEncoder.matches(request.password(), found.getPasswordHash()))
                .orElseThrow(() -> new EmailOrPasswordNotFound("Invalid email or password"));
        if (!user.isEnabled()) {
            throw new ForbiddenException("Account is disabled");
        }
        return toLoginResponse(user);
    }

    private LoginResponse toLoginResponse(User user) {
        return new LoginResponse(
                jwtService.generateToken(user),
                TOKEN_TYPE,
                jwtService.getTtlSeconds(),
                userMapper.toResponse(user)
        );
    }
}
