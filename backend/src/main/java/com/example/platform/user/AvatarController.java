package com.example.platform.user;

import java.io.IOException;
import java.net.URI;
import java.time.Duration;
import java.util.Map;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import software.amazon.awssdk.core.exception.SdkException;

/** The signed-in person's profile photo: replace it, move it in its frame, remove it; and load anyone's (see AvatarService). */
@RestController
public class AvatarController {

    private final AvatarService avatars;

    public AvatarController(AvatarService avatars) {
        this.avatars = avatars;
    }

    /** A new photo, as the raw image body; `aspect` is its width over its height. It starts centred. */
    @PutMapping("/api/account/avatar")
    public AvatarService.Avatar upload(@RequestParam(defaultValue = "1") double aspect, HttpServletRequest request, Authentication authentication) throws IOException {
        // One byte past the limit is enough for the service to turn an oversized photo away.
        return avatars.upload(request.getInputStream().readNBytes(AvatarService.MAX_BYTES + 1), aspect, authentication);
    }

    @PutMapping("/api/account/avatar/frame")
    public AvatarService.Avatar frame(@RequestBody AvatarService.Frame frame, Authentication authentication) {
        return avatars.saveFrame(frame, authentication);
    }

    @DeleteMapping("/api/account/avatar")
    public ResponseEntity<Void> remove(Authentication authentication) {
        avatars.remove(authentication);
        return ResponseEntity.noContent().build();
    }

    /** Sends the browser to the photo itself. Its address carries the photo's version, so this may be kept for an hour. */
    @GetMapping("/api/users/{userId}/avatar")
    public ResponseEntity<Void> image(@PathVariable long userId, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.TEMPORARY_REDIRECT)
                .cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePrivate())
                .header("Referrer-Policy", "no-referrer")
                .location(URI.create(avatars.imageUrl(userId, authentication))).build();
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> failure(ResponseStatusException error) {
        var reason = error.getReason();
        return ResponseEntity.status(error.getStatusCode()).body(Map.of("message", reason == null ? "Something went wrong. Please try again." : reason));
    }

    @ExceptionHandler(SdkException.class)
    public ResponseEntity<Map<String, String>> storageFailure() {
        return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of("message", "File storage is unavailable. Please try again."));
    }
}
