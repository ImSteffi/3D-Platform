package com.example.platform.auth;

import com.example.platform.organization.OrganizationMembershipRepository;
import java.util.List;

import com.example.platform.user.AvatarService;
import com.example.platform.user.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserRepository userRepository;
    private final OrganizationMembershipRepository membershipRepository;
    private final AvatarService avatars;

    public AuthController(
            UserRepository userRepository,
            OrganizationMembershipRepository membershipRepository,
            AvatarService avatars) {
        this.userRepository = userRepository;
        this.membershipRepository = membershipRepository;
        this.avatars = avatars;
    }

    @GetMapping("/csrf")
    public CsrfResponse csrf(CsrfToken csrfToken) {
        return new CsrfResponse(
                csrfToken.getHeaderName(),
                csrfToken.getToken());
    }

    @GetMapping("/me")
    public CurrentUserResponse currentUser(Authentication authentication) {
        var user = userRepository
                .findByEmailIgnoreCase(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));

        return new CurrentUserResponse(
                user.getId(),
                user.getDisplayName(),
                user.getEmail(),
                user.isPlatformAdmin(),
                user.isOwner(),
                membershipRepository.findOrganizationNamesByUserId(user.getId()),
                avatars.avatarOf(user));
    }

    public record CsrfResponse(String headerName, String token) {
    }

    public record CurrentUserResponse(
            long id,
            String displayName,
            String email,
            boolean platformAdmin,
            boolean owner,
            List<String> organizationNames,
            // The profile photo and how it is framed, or null (initials are shown).
            AvatarService.Avatar avatar) {
    }
}