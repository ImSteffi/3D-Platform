package com.example.platform.tour;

import java.io.IOException;
import java.io.InputStream;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.CompletedPart;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.ListPartsRequest;
import software.amazon.awssdk.services.s3.model.Part;
import software.amazon.awssdk.services.s3.model.UploadPartRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

/**
 * Videos on a floor, or of the whole space. The file is stored exactly as it was picked: it goes to storage in parts and the parts are
 * joined as they are, so nothing is re-encoded and a lossless video stays lossless. The parts pass through this
 * server one at a time (16 MB each), so a large file never sits in memory or on the server's disk.
 */
@Service
public class FloorVideoService {
    private static final Logger log = LoggerFactory.getLogger(FloorVideoService.class);

    /** Every part but the last has this size (storage wants equal parts). 16 MB x 10,000 parts covers the limit below. */
    static final long PART_SIZE = 16L * 1024 * 1024;
    static final long MAX_VIDEO_BYTES = 150L * 1024 * 1024 * 1024;
    static final int MAX_VIDEOS_PER_FLOOR = 50;
    /** An upload left unfinished this long (the page was closed) is dropped with its parts. */
    private static final Duration ABANDONED = Duration.ofDays(2);

    private static final Set<String> EXTENSIONS = Set.of(
            "mp4", "m4v", "mov", "qt", "mkv", "webm", "avi", "mxf", "mts", "m2ts", "ts", "mpg", "mpeg", "wmv", "3gp", "hevc", "y4m", "nut", "flv", "ogv");

    private final TourRequestService tours;
    private final FloorVideoRepository videos;
    private final S3Client r2;
    private final S3Presigner signer;
    private final String bucket;

    public FloorVideoService(TourRequestService tours, FloorVideoRepository videos, S3Client r2, S3Presigner signer,
            @Value("${storage.r2.bucket-name}") String bucket) {
        this.tours = tours;
        this.videos = videos;
        this.r2 = r2;
        this.signer = signer;
        this.bucket = bucket;
    }

    public record Start(String name, String type, long size) {}
    public record Plan(Long videoId, long partSize, int partCount) {}

    static int partCount(long size) {
        return (int) ((size + PART_SIZE - 1) / PART_SIZE);
    }

    /** Starts a video on a floor, or, with areaId null, a video of the whole space (not on any floor). */
    @Transactional
    public Plan start(Long id, Long areaId, Start request, Authentication authentication) {
        var area = areaId == null ? null : tours.areaForUpload(id, areaId, authentication);
        var tour = area == null ? tours.spaceForUpload(id, authentication) : area.getTourRequest();
        if (request == null || request.size() <= 0) throw error(400, "This video is empty.");
        if (request.size() > MAX_VIDEO_BYTES)
            throw error(413, "The video is too large. The limit is " + MAX_VIDEO_BYTES / 1024 / 1024 / 1024 + " GB.");
        var name = cleanName(request.name());
        var extension = extension(name);
        var type = request.type() == null ? "" : request.type().strip().toLowerCase(Locale.ROOT);
        if (!type.startsWith("video/") && !EXTENSIONS.contains(extension))
            throw error(400, "Upload a video file (for example MP4, MOV, MKV or MXF).");
        if (!type.matches("video/[a-z0-9.+-]{1,100}")) type = typeOf(extension);
        var siblings = area == null ? videos.findByTourRequest_IdAndAreaIsNullOrderByIdAsc(tour.getId())
                : videos.findByArea_IdOrderByIdAsc(areaId);
        if (siblings.stream().filter(FloorVideo::isComplete).count() >= MAX_VIDEOS_PER_FLOOR)
            throw error(409, (area == null ? "A space" : "A floor") + " can have at most " + MAX_VIDEOS_PER_FLOOR + " videos.");

        var folder = area == null ? TourRequestService.folderOf(tour) : TourRequestService.folderOf(area);
        var key = folder + "videos/" + UUID.randomUUID() + (extension.isEmpty() ? "" : "." + extension);
        var contentType = type;
        var upload = r2.createMultipartUpload(b -> b.bucket(bucket).key(key).contentType(contentType));
        var video = videos.save(new FloorVideo(tour, area, key, name, contentType, request.size(), upload.uploadId(),
                TourRequestService.isViaLink(authentication)));
        return new Plan(video.getId(), PART_SIZE, partCount(request.size()));
    }

    /** One part, sent as the raw request body. Sending the same part again replaces it, so a failed part is simply retried. */
    // No transaction here: a slow connection may take a while to send 16 MB, and that must not hold a database connection.
    public void part(Long id, Long videoId, int number, InputStream body, long length, Authentication authentication) throws IOException {
        var video = video(tours.changeable(id, authentication), videoId);
        if (video.isComplete()) return;
        int count = partCount(video.getSizeBytes());
        if (number < 1 || number > count) throw error(400, "Invalid upload part.");
        long expected = Math.min(PART_SIZE, video.getSizeBytes() - (number - 1) * PART_SIZE);
        if (length >= 0 && length != expected) throw error(400, "This part has the wrong size.");
        // Read in full first: the exact bytes, and a part the storage can take again if its first try fails.
        var bytes = body.readNBytes((int) expected + 1);
        if (bytes.length != expected) throw error(400, "This part has the wrong size.");
        r2.uploadPart(UploadPartRequest.builder().bucket(bucket).key(video.getObjectKey())
                .uploadId(video.getUploadId()).partNumber(number).contentLength(expected).build(), RequestBody.fromBytes(bytes));
    }

    @Transactional
    public TourRequestService.Detail complete(Long id, Long videoId, Authentication authentication) {
        var tour = tours.changeable(id, authentication);
        var video = video(tour, videoId);
        if (!video.isComplete()) {
            var parts = new ArrayList<Part>();
            Integer marker = null;
            do {
                var response = r2.listParts(ListPartsRequest.builder().bucket(bucket).key(video.getObjectKey())
                        .uploadId(video.getUploadId()).partNumberMarker(marker).build());
                parts.addAll(response.parts());
                marker = Boolean.TRUE.equals(response.isTruncated()) ? response.nextPartNumberMarker() : null;
            } while (marker != null);
            int count = partCount(video.getSizeBytes());
            if (parts.size() != count) throw error(409, "Some parts of the video are missing. Upload it again.");
            for (int i = 0; i < count; i++) {
                long expected = Math.min(PART_SIZE, video.getSizeBytes() - i * PART_SIZE);
                if (parts.get(i).partNumber() != i + 1 || parts.get(i).size() != expected)
                    throw error(409, "A part of the video did not arrive whole. Upload it again.");
            }
            var completed = parts.stream().map(p -> CompletedPart.builder().partNumber(p.partNumber()).eTag(p.eTag()).build()).toList();
            r2.completeMultipartUpload(b -> b.bucket(bucket).key(video.getObjectKey())
                    .uploadId(video.getUploadId()).multipartUpload(m -> m.parts(completed)));
            long stored = r2.headObject(b -> b.bucket(bucket).key(video.getObjectKey())).contentLength();
            if (stored != video.getSizeBytes()) throw error(409, "The stored video does not match the file. Upload it again.");
            video.complete();
            videos.saveAndFlush(video);
        }
        return tours.detailFor(tour, authentication, true);
    }

    /** Deletes a video, or stops one that is still coming in. A gallery link may delete only the videos it added. */
    @Transactional
    public TourRequestService.Detail delete(Long id, Long videoId, Authentication authentication) {
        var tour = tours.changeable(id, authentication);
        var video = video(tour, videoId);
        if (TourRequestService.isViaLink(authentication) && !video.isViaLink())
            throw error(403, "Only videos added through this link can be deleted here.");
        tours.abortUpload(video);
        videos.delete(video);
        videos.flush();
        try {
            r2.deleteObject(b -> b.bucket(bucket).key(video.getObjectKey()));
        } catch (SdkException ignored) {
            // A leftover object only costs storage.
        }
        return tours.detailFor(tour, authentication, false);
    }

    /** A short-lived link to the stored file: played in the page, or saved under its own name. */
    @Transactional(readOnly = true)
    public String url(Long id, Long videoId, boolean download, Authentication authentication) {
        var video = video(tours.readable(id, authentication), videoId);
        if (!video.isComplete()) throw error(404, "Video not found.");
        var request = GetObjectRequest.builder().bucket(bucket).key(video.getObjectKey())
                .responseCacheControl("private, no-store").responseContentType(video.getContentType());
        if (download) request.responseContentDisposition(TourRequestService.attachment(video.getFileName()));
        return signer.presignGetObject(GetObjectPresignRequest.builder()
                .signatureDuration(Duration.ofHours(6)).getObjectRequest(request.build()).build()).url().toString();
    }

    /** Uploads given up on (the page was closed halfway) are dropped, with the parts already stored. */
    @org.springframework.context.event.EventListener(org.springframework.boot.context.event.ApplicationReadyEvent.class)
    @Transactional
    public void dropAbandoned() {
        var stale = videos.findByUploadIdIsNotNullAndCreatedAtBefore(Instant.now().minus(ABANDONED));
        stale.forEach(tours::abortUpload);
        videos.deleteAll(stale);
        if (!stale.isEmpty()) log.info("Dropped {} unfinished video uploads", stale.size());
    }

    private FloorVideo video(TourRequest tour, Long videoId) {
        var video = videos.findById(videoId).orElseThrow(() -> error(404, "Video not found."));
        if (!video.getTourRequest().getId().equals(tour.getId())) throw error(404, "Video not found.");
        return video;
    }

    private static String cleanName(String name) {
        var clean = TourRequestService.safeName(name == null || name.isBlank() ? "video" : name);
        return clean.length() > 200 ? clean.substring(clean.length() - 200) : clean;
    }

    private static String extension(String name) {
        int dot = name.lastIndexOf('.');
        if (dot < 0 || dot == name.length() - 1) return "";
        var ext = name.substring(dot + 1).toLowerCase(Locale.ROOT);
        return ext.matches("[a-z0-9]{1,8}") ? ext : "";
    }

    private static String typeOf(String extension) {
        return switch (extension) {
            case "mp4", "m4v" -> "video/mp4";
            case "mov", "qt" -> "video/quicktime";
            case "mkv" -> "video/x-matroska";
            case "webm" -> "video/webm";
            case "avi" -> "video/x-msvideo";
            case "mxf" -> "application/mxf";
            case "mts", "m2ts", "ts" -> "video/mp2t";
            case "mpg", "mpeg" -> "video/mpeg";
            case "wmv" -> "video/x-ms-wmv";
            case "3gp" -> "video/3gpp";
            case "ogv" -> "video/ogg";
            default -> "application/octet-stream";
        };
    }

    private static ResponseStatusException error(int status, String message) {
        return new ResponseStatusException(HttpStatus.valueOf(status), message);
    }
}
