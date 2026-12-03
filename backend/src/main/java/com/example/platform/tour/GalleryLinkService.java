package com.example.platform.tour;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;

import com.example.platform.user.User;
import com.example.platform.user.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Gallery links: the team creates a customer's account and space, then sends one link.
 * Opening it signs that customer in (no password) and opens the space to add photos.
 */
@Service
public class GalleryLinkService {
    static final Duration LIFETIME = Duration.ofDays(7);
    /** The longest a dated link may run; past that, choose no end. */
    static final Duration LONGEST = Duration.ofDays(3650);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final GalleryLinkRepository links;
    private final TourRequestRepository tours;
    private final UserRepository users;

    public GalleryLinkService(GalleryLinkRepository links, TourRequestRepository tours, UserRepository users) {
        this.links = links;
        this.tours = tours;
        this.users = users;
    }

    /** expiresAt is null for a link with no end: it works until it is turned off or replaced. videos: it may upload videos. */
    public record Link(String token, Instant expiresAt, boolean videos) {}
    /** Who the link signs in, which space it opens, and whether it may upload videos there. */
    public record Redeemed(String email, Long tourRequestId, boolean videos) {}

    private static Link of(GalleryLink link) {
        return new Link(link.getToken(), link.getExpiresAt(), link.isVideos());
    }

    @Transactional(readOnly = true)
    public Link current(Long tourRequestId, Authentication authentication) {
        admin(authentication);
        return links.findByTourRequest_Id(tourRequestId)
                .filter(link -> !link.isExpired())
                .map(GalleryLinkService::of)
                .orElse(null);
    }

    /**
     * Creates the space's link, or replaces it with a fresh one (the old one stops working). It works for the given
     * time, or, with lifetime null, until an administrator turns it off or replaces it. videos: whether it may upload
     * videos; null keeps what a replaced link had (off for a first link).
     */
    @Transactional
    public Link create(Long tourRequestId, Duration lifetime, Boolean videos, Authentication authentication) {
        admin(authentication);
        checkLifetime(lifetime);
        var tour = tours.findById(tourRequestId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Space not found."));
        if (tour.getUser().isPlatformAdmin())
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A link cannot sign in an administrator.");
        var token = newToken();
        var expiresAt = lifetime == null ? null : Instant.now().plus(lifetime);
        var link = links.findByTourRequest_Id(tourRequestId).orElse(null);
        if (link == null) link = links.save(new GalleryLink(tour, token, expiresAt, Boolean.TRUE.equals(videos)));
        else {
            link.renew(token, expiresAt);
            if (videos != null) link.setVideos(videos);
        }
        return of(link);
    }

    /** Lets whoever holds the space's working link upload videos, or stops that. The link stays the same. */
    @Transactional
    public Link setVideos(Long tourRequestId, boolean videos, Authentication authentication) {
        admin(authentication);
        var link = working(tourRequestId);
        link.setVideos(videos);
        return of(link);
    }

    private GalleryLink working(Long tourRequestId) {
        return links.findByTourRequest_Id(tourRequestId).filter(found -> !found.isExpired())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "This space has no working link. Create one first."));
    }

    /**
     * Changes how long the space's working link works, counted from now (null: no end). The link stays the same, so
     * the customer keeps using the one they have.
     */
    @Transactional
    public Link setLifetime(Long tourRequestId, Duration lifetime, Authentication authentication) {
        admin(authentication);
        checkLifetime(lifetime);
        var link = working(tourRequestId);
        link.setExpiresAt(lifetime == null ? null : Instant.now().plus(lifetime));
        return of(link);
    }

    private static void checkLifetime(Duration lifetime) {
        if (lifetime != null && (lifetime.isNegative() || lifetime.isZero() || lifetime.compareTo(LONGEST) > 0))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose between 1 and 3650 days, or no end.");
    }

    @Transactional
    public void revoke(Long tourRequestId, Authentication authentication) {
        admin(authentication);
        links.findByTourRequest_Id(tourRequestId).ifPresent(links::delete);
    }

    /** Checks a link. Unknown and expired links look the same to the visitor. */
    @Transactional(readOnly = true)
    public Redeemed redeem(String token) {
        if (token == null || token.length() < 20 || token.length() > 64) throw gone();
        var link = links.findByToken(token).orElseThrow(GalleryLinkService::gone);
        if (link.isExpired()) throw gone();
        var owner = link.getTourRequest().getUser();
        if (owner.isPlatformAdmin()) throw gone();
        return new Redeemed(owner.getEmail(), link.getTourRequest().getId(), link.isVideos());
    }

    private static ResponseStatusException gone() {
        return new ResponseStatusException(HttpStatus.GONE, "This link has expired or is no longer valid. Ask us for a new one.");
    }

    private User admin(Authentication authentication) {
        var user = users.findByEmailIgnoreCase(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (!user.isPlatformAdmin()) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        return user;
    }

    private static String newToken() {
        var bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
