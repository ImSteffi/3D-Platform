package com.example.platform.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

class AvatarServiceTest {

    private static final byte[] JPEG = {(byte) 0xff, (byte) 0xd8, (byte) 0xff, 0x00};

    private final UserRepository users = mock(UserRepository.class);
    private final S3Client r2 = mock(S3Client.class);
    private final AvatarService service = new AvatarService(users, r2, mock(S3Presigner.class), "test");
    private User me;
    private User other;

    @BeforeEach
    void setUp() {
        me = person(10L, "me@example.com", false);
        other = person(11L, "other@example.com", false);
        when(users.findByEmailIgnoreCase("me@example.com")).thenReturn(Optional.of(me));
        when(users.findById(11L)).thenReturn(Optional.of(other));
    }

    @Test
    void uploadStoresThePhotoCentredAndRemovesTheOldOne() {
        me.setAvatar("users/10/avatar/old", null);

        var avatar = service.upload(JPEG, 0.8, auth("me@example.com"));

        verify(r2).putObject(any(PutObjectRequest.class), any(RequestBody.class));
        verify(r2).deleteObject(DeleteObjectRequest.builder().bucket("test").key("users/10/avatar/old").build());
        assertThat(me.getAvatarKey()).startsWith("users/10/avatar/").isNotEqualTo("users/10/avatar/old");
        assertThat(avatar.url()).startsWith("/api/users/10/avatar?v=");
        assertThat(avatar.frame()).isEqualTo(new AvatarService.Frame(0, 0, 1, 0, false, false, 0.8, "original", 0, 0, 0));
    }

    @Test
    void uploadTurnsAwayWhatIsNotAPhoto() {
        assertThatThrownBy(() -> service.upload("hello".getBytes(), 1, auth("me@example.com")))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("JPG, PNG or WebP");
        verify(r2, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    void framesAreKeptInsideTheirRanges() {
        me.setAvatar("users/10/avatar/a", null);

        var avatar = service.saveFrame(new AvatarService.Frame(9, -9, 0.2, 720, true, false, 1.5, "glitter", 300, -300, 50), auth("me@example.com"));

        assertThat(avatar.frame()).isEqualTo(new AvatarService.Frame(3, -3, 1, 360, true, false, 1.5, "original", 100, -100, 50));
    }

    @Test
    void aFrameNeedsAPhoto() {
        assertThatThrownBy(() -> service.saveFrame(new AvatarService.Frame(0, 0, 1, 0, false, false, 1, "original", 0, 0, 0), auth("me@example.com")))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("Add a photo first");
    }

    @Test
    void peopleCannotLoadSomeoneElsesPhoto() {
        other.setAvatar("users/11/avatar/a", null);

        assertThatThrownBy(() -> service.imageUrl(11L, auth("me@example.com"))).isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void removingClearsThePhoto() {
        me.setAvatar("users/10/avatar/a", "{}");

        service.remove(auth("me@example.com"));

        assertThat(me.getAvatarKey()).isNull();
        assertThat(service.avatarOf(me)).isNull();
        verify(r2).deleteObject(DeleteObjectRequest.builder().bucket("test").key("users/10/avatar/a").build());
    }

    private static User person(long id, String email, boolean admin) {
        var user = admin ? User.admin("Name", email, "x") : new User("Name", email, "x");
        ReflectionTestUtils.setField(user, "id", id);
        return user;
    }

    private static Authentication auth(String email) {
        return new UsernamePasswordAuthenticationToken(email, "x");
    }
}
