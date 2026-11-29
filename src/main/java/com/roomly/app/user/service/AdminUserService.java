package com.roomly.app.user.service;

import com.roomly.app.common.dto.PageResponse;
import com.roomly.app.common.exception.BadRequestException;
import com.roomly.app.common.exception.UserAlreadyExistsException;
import com.roomly.app.common.exception.UserNotFoundException;
import com.roomly.app.user.component.UserMapper;
import com.roomly.app.user.dto.AdminUpdateUserRequest;
import com.roomly.app.user.dto.CreateUserRequest;
import com.roomly.app.user.dto.ResetPasswordRequest;
import com.roomly.app.user.dto.UserResponse;
import com.roomly.app.user.entity.User;
import com.roomly.app.user.enums.UserRole;
import com.roomly.app.user.repository.UserRepository;
import com.roomly.app.user.repository.UserSpecifications;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminUserService {

    private final UserRepository userRepository;
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;

    public PageResponse<UserResponse> search(String query, UserRole role, Boolean enabled, Pageable pageable) {
        return PageResponse.from(
                userRepository.findAll(UserSpecifications.filter(query, role, enabled), pageable)
                        .map(userMapper::toResponse)
        );
    }

    public UserResponse getById(Long id) {
        return userMapper.toResponse(getUser(id));
    }

    @Transactional
    public UserResponse create(CreateUserRequest request) {
        String email = User.normalizeEmail(request.email());
        if (userRepository.existsByEmail(email)) {
            throw new UserAlreadyExistsException("User with email " + email + " already exists");
        }
        User user = new User();
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setFirstName(request.firstName().trim());
        user.setLastName(request.lastName().trim());
        user.setRole(request.role() != null ? request.role() : UserRole.USER);
        return userMapper.toResponse(userRepository.saveAndFlush(user));
    }

    @Transactional
    public UserResponse update(Long id, AdminUpdateUserRequest request, String actingAdminEmail) {
        User user = getUser(id);
        boolean self = isSelf(user, actingAdminEmail);

        if (request.firstName() != null) {
            user.setFirstName(request.firstName().trim());
        }
        if (request.lastName() != null) {
            user.setLastName(request.lastName().trim());
        }
        if (request.role() != null && request.role() != user.getRole()) {
            if (self) {
                throw new BadRequestException("You cannot change your own role");
            }
            user.setRole(request.role());
        }
        if (request.enabled() != null && request.enabled() != user.isEnabled()) {
            if (self) {
                throw new BadRequestException("You cannot disable your own account");
            }
            user.setEnabled(request.enabled());
        }
        return userMapper.toResponse(userRepository.saveAndFlush(user));
    }

    @Transactional
    public void resetPassword(Long id, ResetPasswordRequest request) {
        User user = getUser(id);
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
    }

    @Transactional
    public void delete(Long id, String actingAdminEmail) {
        User user = getUser(id);
        if (isSelf(user, actingAdminEmail)) {
            throw new BadRequestException("You cannot delete your own account");
        }
        userRepository.delete(user);
        userRepository.flush();
    }

    private User getUser(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new UserNotFoundException("User not found: " + id));
    }

    private static boolean isSelf(User user, String actingAdminEmail) {
        return user.getEmail().equals(User.normalizeEmail(actingAdminEmail));
    }
}
