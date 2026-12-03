package com.example.platform.tour;

import java.time.Instant;

import jakarta.persistence.*;

/** A video added to a floor, or to the whole space (area null), stored exactly as uploaded. See V31 and V32. */
@Entity
@Table(name = "floor_videos", schema = "public")
public class FloorVideo {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tour_request_id", nullable = false)
    private TourRequest tourRequest;

    // Null for a video of the whole space, not on any floor.
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "area_id")
    private TourArea area;

    @Column(name = "object_key", nullable = false, length = 1000)
    private String objectKey;

    @Column(name = "file_name", nullable = false, length = 255)
    private String fileName;

    @Column(name = "content_type", nullable = false, length = 120)
    private String contentType;

    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;

    // Set while the parts are still coming in; null once the video is complete.
    @Column(name = "upload_id", length = 1024)
    private String uploadId;

    @Column(name = "via_link", nullable = false)
    private boolean viaLink;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    protected FloorVideo() {
    }

    FloorVideo(TourRequest tourRequest, TourArea area, String objectKey, String fileName, String contentType, long sizeBytes,
            String uploadId, boolean viaLink) {
        this.tourRequest = tourRequest;
        this.area = area;
        this.objectKey = objectKey;
        this.fileName = fileName;
        this.contentType = contentType;
        this.sizeBytes = sizeBytes;
        this.uploadId = uploadId;
        this.viaLink = viaLink;
    }

    void complete() { this.uploadId = null; }

    public Long getId() { return id; }
    public TourRequest getTourRequest() { return tourRequest; }
    public TourArea getArea() { return area; }
    public String getObjectKey() { return objectKey; }
    public String getFileName() { return fileName; }
    public String getContentType() { return contentType; }
    public long getSizeBytes() { return sizeBytes; }
    public String getUploadId() { return uploadId; }
    public boolean isComplete() { return uploadId == null; }
    public boolean isViaLink() { return viaLink; }
    public Instant getCreatedAt() { return createdAt; }
}
