package com.example.platform.organization;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.HashSet;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class NewPasswordTest {

    @Test
    void fourGroupsOfFourEasyToReadSigns() {
        for (int i = 0; i < 1000; i++) {
            var password = OrganizationUserService.newPassword();
            assertTrue(password.matches("([A-HJ-NP-Za-km-z2-9]{4}-){3}[A-HJ-NP-Za-km-z2-9]{4}"), password);
            assertTrue(password.getBytes(StandardCharsets.UTF_8).length <= 72, "fits bcrypt");
        }
    }

    @Test
    void neverTheSameTwice() {
        var seen = new HashSet<String>();
        for (int i = 0; i < 10_000; i++) seen.add(OrganizationUserService.newPassword());
        assertEquals(10_000, seen.size());
    }

    @Test
    void usesEverySign() {
        var used = new HashSet<Character>();
        for (int i = 0; i < 2000; i++)
            for (char c : OrganizationUserService.newPassword().replace("-", "").toCharArray()) used.add(c);
        assertEquals(OrganizationUserService.PASSWORD_SIGNS.length(), used.size());
    }
}
