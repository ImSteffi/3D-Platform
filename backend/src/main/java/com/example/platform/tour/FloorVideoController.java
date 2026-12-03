package com.example.platform.tour;

import java.io.IOException;
import java.net.URI;
import java.util.Map;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.core.exception.SdkException;

/** A floor's videos for people signed in to the space. The gallery link has the same calls (GalleryLinkController). */
@RestController
@RequestMapping("/api/tour-requests/{id}")
public class FloorVideoController {
    private final FloorVideoService videos;

    public FloorVideoController(FloorVideoService videos) { this.videos = videos; }

    @PostMapping("/areas/{areaId}/videos")
    public FloorVideoService.Plan start(@PathVariable Long id, @PathVariable Long areaId,
            @RequestBody FloorVideoService.Start request, Authentication authentication) {
        return videos.start(id, areaId, request, authentication);
    }

    /** A video of the whole space, not on any floor. */
    @PostMapping("/videos")
    public FloorVideoService.Plan startForSpace(@PathVariable Long id, @RequestBody FloorVideoService.Start request,
            Authentication authentication) {
        return videos.start(id, null, request, authentication);
    }

    @PutMapping("/videos/{videoId}/parts/{number}")
    public ResponseEntity<Void> part(@PathVariable Long id, @PathVariable Long videoId, @PathVariable int number,
            HttpServletRequest request, Authentication authentication) throws IOException {
        videos.part(id, videoId, number, request.getInputStream(), request.getContentLengthLong(), authentication);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/videos/{videoId}/complete")
    public TourRequestService.Detail complete(@PathVariable Long id, @PathVariable Long videoId, Authentication authentication) {
        return videos.complete(id, videoId, authentication);
    }

    @DeleteMapping("/videos/{videoId}")
    public TourRequestService.Detail delete(@PathVariable Long id, @PathVariable Long videoId, Authentication authentication) {
        return videos.delete(id, videoId, authentication);
    }

    @GetMapping("/videos/{videoId}")
    public ResponseEntity<Void> play(@PathVariable Long id, @PathVariable Long videoId, Authentication authentication) {
        return redirect(videos.url(id, videoId, false, authentication));
    }

    @GetMapping("/videos/{videoId}/download")
    public ResponseEntity<Void> download(@PathVariable Long id, @PathVariable Long videoId, Authentication authentication) {
        return redirect(videos.url(id, videoId, true, authentication));
    }

    static ResponseEntity<Void> redirect(String url) {
        return ResponseEntity.status(HttpStatus.TEMPORARY_REDIRECT).cacheControl(CacheControl.noStore())
                .header("Referrer-Policy", "no-referrer").location(URI.create(url)).build();
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> failure(ResponseStatusException error) {
        return ResponseEntity.status(error.getStatusCode())
                .body(Map.of("message", error.getReason() == null ? "Request failed." : error.getReason()));
    }

    @ExceptionHandler(SdkException.class)
    public ResponseEntity<Map<String, String>> storageFailure() {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(Map.of("message", "Storage is unavailable right now. Please try again."));
    }
}
