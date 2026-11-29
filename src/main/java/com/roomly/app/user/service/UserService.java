package com.roomly.app.user.service;

import com.roomly.app.common.exception.BadRequestException;
import com.roomly.app.common.exception.UserNotFoundException;
import com.roomly.app.user.component.UserMapper;
import com.roomly.app.user.dto.ChangePasswordRequest;
import com.roomly.app.user.dto.UpdateProfileRequest;
import com.roomly.app.user.dto.UserResponse;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserService {

    private final UserRepository userRepository;
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;

    public UserResponse getCurrentUser(String email) {
        return userMapper.toResponse(getByEmail(email));
    }

    @Transactional
    public UserResponse updateProfile(String email, UpdateProfileRequest request) {
        User user = getByEmail(email);
        user.setFirstName(request.firstName().trim());
        user.setLastName(request.lastName().trim());
        return userMapper.toResponse(userRepository.saveAndFlush(user));
    }

    @Transactional
    public void changePassword(String email, ChangePasswordRequest request) {
        User user = getByEmail(email);
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Current password is incorrect");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BadRequestException("New password must differ from the current one");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
    }

    public User getByEmail(String email) {
        return userRepository.findByEmail(User.normalizeEmail(email))
                .orElseThrow(() -> new UserNotFoundException("User not found: " + email));
    }
}
