package com.example.platform.user;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
// Writes only the columns that changed: the app may update name, email and password, never the admin or owner flags.
@org.hibernate.annotations.DynamicUpdate
@Table(name = "users", schema = "public")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "display_name", nullable = false, length = 200)
    private String displayName;

    @Column(name = "email", nullable = false, length = 254)
    private String email;

    @Column(name = "password_hash", nullable = false, length = 255)
    private String passwordHash;

    @Column(name = "is_platform_admin", nullable = false)
    private boolean platformAdmin;

    // The one admin who adds and removes the other admins. Never removable.
    @Column(name = "is_owner", nullable = false)
    private boolean owner;

    // Profile photo: the original image's storage key, and how it is framed (JSON, see AvatarService.Frame). Null: no photo.
    @Column(name = "avatar_key", length = 300)
    private String avatarKey;

    @Column(name = "avatar_frame", length = 2000)
    private String avatarFrame;

    protected User() {
    }

    public User(String displayName, String email, String passwordHash) {
        this.displayName = displayName;
        this.email = email;
        this.passwordHash = passwordHash;
        this.platformAdmin = false;
    }

    public Long getId() {
        return id;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getEmail() {
        return email;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public boolean isPlatformAdmin() {
        return platformAdmin;
    }

    public void setDisplayName(String displayName) { this.displayName = displayName; }
    public void setEmail(String email) { this.email = email; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }

    public boolean isOwner() {
        return owner;
    }

    public String getAvatarKey() { return avatarKey; }
    public String getAvatarFrame() { return avatarFrame; }
    public void setAvatar(String key, String frame) { this.avatarKey = key; this.avatarFrame = frame; }
    public void setAvatarFrame(String frame) { this.avatarFrame = frame; }

    /** A team member: can do all the work, but is not the owner. */
    public static User admin(String displayName, String email, String passwordHash) {
        var user = new User(displayName, email, passwordHash);
        user.platformAdmin = true;
        return user;
    }
}