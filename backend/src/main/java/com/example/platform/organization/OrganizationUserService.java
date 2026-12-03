package com.example.platform.organization;

import com.example.platform.user.User;
import com.example.platform.user.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.util.List;
import java.util.Locale;

@Service
public class OrganizationUserService {

    private final OrganizationRepository organizationRepository;
    private final OrganizationMembershipRepository membershipRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public OrganizationUserService(
            OrganizationRepository organizationRepository,
            OrganizationMembershipRepository membershipRepository,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder) {
        this.organizationRepository = organizationRepository;
        this.membershipRepository = membershipRepository;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public List<UserResponse> list(Long organizationId) {
        if (!organizationRepository.existsById(organizationId)) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Organization not found");
        }

        return membershipRepository
                .findByOrganization_IdOrderByIdAsc(organizationId)
                .stream()
                .map(membership -> toResponse(membership, organizationId))
                .toList();
    }

    /**
     * Letters and digits that cannot be mistaken for each other when read aloud or copied by hand:
     * no 0/O, 1/l/I. 55 signs, so 16 of them give about 92 bits.
     */
    static final String PASSWORD_SIGNS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    static final int PASSWORD_GROUPS = 4;
    static final int PASSWORD_GROUP_LENGTH = 4;
    private static final SecureRandom RANDOM = new SecureRandom();

    /** A new password such as "Kx7m-Qp3R-zH9w-Tn4e". SecureRandom.nextInt(bound) has no modulo bias. */
    static String newPassword() {
        var password = new StringBuilder();
        for (int group = 0; group < PASSWORD_GROUPS; group++) {
            if (group > 0) password.append('-');
            for (int i = 0; i < PASSWORD_GROUP_LENGTH; i++)
                password.append(PASSWORD_SIGNS.charAt(RANDOM.nextInt(PASSWORD_SIGNS.length())));
        }
        return password.toString();
    }

    @Transactional
    public CreatedUser create(
            Long organizationId,
            String displayName,
            String email) {

        var organization = organizationRepository.findById(organizationId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Organization not found"));

        var normalizedEmail = email.strip().toLowerCase(Locale.ROOT);

        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Email already exists");
        }

        var password = newPassword();

        var user = new User(
                displayName.strip(),
                normalizedEmail,
                passwordEncoder.encode(password));

        var savedUser = userRepository.saveAndFlush(user);

        var membership = new OrganizationMembership(
                organization, savedUser);

        var savedMembership = membershipRepository.saveAndFlush(membership);

        return new CreatedUser(toResponse(savedMembership, organizationId), password);
    }

    /** The new person, and their password in plain text. Only in this one answer: it is stored hashed. */
    public record CreatedUser(UserResponse user, String password) {
    }

    private UserResponse toResponse(
            OrganizationMembership membership,
            Long organizationId) {

        var user = membership.getUser();

        return new UserResponse(
                user.getId(),
                organizationId,
                user.getDisplayName(),
                user.getEmail(),
                membership.getRole());
    }

    public record UserResponse(
            Long id,
            Long organizationId,
            String displayName,
            String email,
            String role) {
    }
}