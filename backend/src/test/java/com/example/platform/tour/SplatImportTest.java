package com.example.platform.tour;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** A 3DGS the team brings in is known by its first bytes: SPZ is gzip, PLY starts with "ply". */
class SplatImportTest {

    @TempDir Path dir;

    @Test
    void knowsSpzPlyAndAnythingElse() throws Exception {
        assertThat(SplatService.sourceFormat(write("a.spz", new byte[] { 0x1f, (byte) 0x8b, 8, 0 }))).isEqualTo("spz");
        assertThat(SplatService.sourceFormat(write("a.ply", "ply\nformat binary_little_endian 1.0\n".getBytes()))).isEqualTo("ply");
        assertThat(SplatService.sourceFormat(write("a.jpg", new byte[] { (byte) 0xff, (byte) 0xd8, (byte) 0xff, 0 }))).isNull();
        assertThat(SplatService.sourceFormat(write("a.txt", "plywood".getBytes()))).isNull();
        assertThat(SplatService.sourceFormat(write("empty", new byte[0]))).isNull();
    }

    private Path write(String name, byte[] bytes) throws Exception {
        return Files.write(dir.resolve(name), bytes);
    }
}
