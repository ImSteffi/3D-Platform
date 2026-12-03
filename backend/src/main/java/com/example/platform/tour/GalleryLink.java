package com.example.platform.tour;

import java.time.Instant;

import jakarta.persistence.*;

/** A link that signs a space's owner in and opens that space. See V16. */
@Entity
@Table(name = "gallery_links", schema = "public")
public class GalleryLink {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tour_request_id", nullable = false, unique = true)
    private TourRequest tourRequest;

    @Column(name = "token", nullable = false, length = 64, unique = true)
    private String token;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    // Null: the link has no end and works until it is turned off.
    @Column(name = "expires_at")
    private Instant expiresAt;

    // Whoever holds the link may upload videos. Set by the team; see V32.
    @Column(name = "videos", nullable = false)
    private boolean videos;

    protected GalleryLink() {
    }

    GalleryLink(TourRequest tourRequest, String token, Instant expiresAt, boolean videos) {
        this.tourRequest = tourRequest;
        this.token = token;
        this.expiresAt = expiresAt;
        this.videos = videos;
    }

    void setVideos(boolean videos) { this.videos = videos; }
    public boolean isVideos() { return videos; }

    void renew(String token, Instant expiresAt) {
        this.token = token;
        this.expiresAt = expiresAt;
        this.createdAt = Instant.now();
    }

    /** Changes how long the same link works (null: no end). The link itself stays as it is. */
    void setExpiresAt(Instant expiresAt) { this.expiresAt = expiresAt; }

    public TourRequest getTourRequest() { return tourRequest; }
    public String getToken() { return token; }
    public Instant getExpiresAt() { return expiresAt; }
    boolean isExpired() { return expiresAt != null && !Instant.now().isBefore(expiresAt); }
}
