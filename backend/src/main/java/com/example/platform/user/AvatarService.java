package com.example.platform.user;

import java.time.Duration;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import tools.jackson.databind.json.JsonMapper;

/**
 * Each person's own profile photo. The original image is kept whole; how it sits in the round frame (where, how large,
 * turned, flipped, with which filter and adjustments) is stored next to it, so it can be moved again at any time.
 */
@Service
public class AvatarService {

    /** Photos are made smaller in the browser before they are sent; this leaves room for a large original. */
    public static final int MAX_BYTES = 10 * 1024 * 1024;
    private static final JsonMapper JSON = JsonMapper.builder().build();

    /**
     * How the photo sits in the round frame. All lengths are in frame widths, so the same frame shows the same at any size.
     * x, y: where the photo's centre is, from the frame's centre. zoom: 1 is the photo just covering the frame.
     * rotate: degrees. aspect: the photo's width over its height. filter: one of the named looks.
     * brightness, contrast, saturation: -100 to 100, 0 is unchanged.
     */
    public record Frame(double x, double y, double zoom, double rotate, boolean flipX, boolean flipY, double aspect,
                        String filter, double brightness, double contrast, double saturation) {
        static final java.util.Set<String> FILTERS = java.util.Set.of("original", "studio", "spotlight", "prime", "classic", "edge", "luminate", "mono");

        /** The same frame with every value inside its range, and an unknown filter as the original. */
        Frame clean() {
            return new Frame(clamp(x, -3, 3), clamp(y, -3, 3), clamp(zoom, 1, 4), clamp(rotate, -360, 360), flipX, flipY,
                    clamp(aspect, .1, 10), FILTERS.contains(filter) ? filter : "original",
                    clamp(brightness, -100, 100), clamp(contrast, -100, 100), clamp(saturation, -100, 100));
        }

        static Frame centred(double aspect) {
            return new Frame(0, 0, 1, 0, false, false, aspect, "original", 0, 0, 0);
        }

        private static double clamp(double value, double min, double max) {
            return Double.isFinite(value) ? Math.max(min, Math.min(max, value)) : min;
        }
    }

    /** What the app shows: where to load the photo (a new address whenever the photo changes) and how to frame it. */
    public record Avatar(String url, Frame frame) {
    }

    private final UserRepository users;
    private final S3Client r2;
    private final S3Presigner signer;
    private final String bucket;

    public AvatarService(UserRepository users, S3Client r2, S3Presigner signer, @Value("${storage.r2.bucket-name}") String bucket) {
        this.users = users;
        this.r2 = r2;
        this.signer = signer;
        this.bucket = bucket;
    }

    /** The person's photo as the app shows it, or null when they have none. */
    public Avatar avatarOf(User user) {
        if (user.getAvatarKey() == null) return null;
        var key = user.getAvatarKey();
        return new Avatar("/api/users/" + user.getId() + "/avatar?v=" + key.substring(key.lastIndexOf('/') + 1), frameOf(user));
    }

    /** Replaces the signed-in person's photo with a new one, centred; the old image is removed from storage. */
    @Transactional
    public Avatar upload(byte[] image, double aspect, Authentication authentication) {
        var user = me(authentication);
        if (image.length == 0) throw error(HttpStatus.BAD_REQUEST, "Choose a photo first.");
        if (image.length > MAX_BYTES) throw error(HttpStatus.PAYLOAD_TOO_LARGE, "This photo is too large. Use one under 10 MB.");
        var type = imageType(image);
        if (type == null) throw error(HttpStatus.BAD_REQUEST, "Use a JPG, PNG or WebP photo.");
        var old = user.getAvatarKey();
        var key = "users/" + user.getId() + "/avatar/" + UUID.randomUUID();
        r2.putObject(PutObjectRequest.builder().bucket(bucket).key(key).contentType(type).build(), RequestBody.fromBytes(image));
        user.setAvatar(key, write(Frame.centred(aspect).clean()));
        users.save(user);
        if (old != null) discard(old);
        return avatarOf(user);
    }

    /** Saves where the signed-in person's photo sits in the frame. */
    @Transactional
    public Avatar saveFrame(Frame frame, Authentication authentication) {
        var user = me(authentication);
        if (user.getAvatarKey() == null) throw error(HttpStatus.CONFLICT, "Add a photo first.");
        if (frame == null) throw error(HttpStatus.BAD_REQUEST, "Nothing to save.");
        user.setAvatarFrame(write(frame.clean()));
        users.save(user);
        return avatarOf(user);
    }

    /** Takes the signed-in person's photo away; their initials show again. */
    @Transactional
    public void remove(Authentication authentication) {
        var user = me(authentication);
        var old = user.getAvatarKey();
        user.setAvatar(null, null);
        users.save(user);
        if (old != null) discard(old);
    }

    /**
     * A short-lived link to a person's photo. People see their own photo; the team sees everyone's.
     * The link may be kept by the browser for an hour: the address changes when the photo does.
     */
    @Transactional(readOnly = true)
    public String imageUrl(long userId, Authentication authentication) {
        var viewer = me(authentication);
        if (!viewer.getId().equals(userId) && !viewer.isPlatformAdmin()) throw error(HttpStatus.NOT_FOUND, "No photo.");
        var user = users.findById(userId).orElseThrow(() -> error(HttpStatus.NOT_FOUND, "No photo."));
        if (user.getAvatarKey() == null) throw error(HttpStatus.NOT_FOUND, "No photo.");
        return signer.presignGetObject(GetObjectPresignRequest.builder()
                .signatureDuration(Duration.ofHours(2))
                .getObjectRequest(GetObjectRequest.builder().bucket(bucket).key(user.getAvatarKey())
                        .responseCacheControl("private, max-age=3600").build())
                .build()).url().toString();
    }

    private Frame frameOf(User user) {
        try {
            return user.getAvatarFrame() == null ? Frame.centred(1) : JSON.readValue(user.getAvatarFrame(), Frame.class).clean();
        } catch (RuntimeException unreadable) {
            return Frame.centred(1);
        }
    }

    private static String write(Frame frame) {
        return JSON.writeValueAsString(frame);
    }

    private User me(Authentication authentication) {
        return users.findByEmailIgnoreCase(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    private void discard(String key) {
        try {
            r2.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(key).build());
        } catch (SdkException ignored) {
            // Only storage space: the photo is no longer pointed at.
        }
    }

    /** JPEG, PNG or WebP by their first bytes, or null. */
    static String imageType(byte[] b) {
        if (b.length >= 3 && (b[0] & 0xff) == 0xff && (b[1] & 0xff) == 0xd8 && (b[2] & 0xff) == 0xff) return "image/jpeg";
        if (b.length >= 8 && (b[0] & 0xff) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return "image/png";
        if (b.length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return "image/webp";
        return null;
    }

    private static ResponseStatusException error(HttpStatus status, String message) {
        return new ResponseStatusException(status, message);
    }
}
