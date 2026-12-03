-- Videos added to a floor, kept byte for byte as they were uploaded (no re-encoding), so lossless files stay lossless.
-- They go to storage in parts (multipart upload); upload_id is set until the last part is in, and such a video is not shown.
CREATE TABLE public.floor_videos (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    area_id BIGINT NOT NULL REFERENCES public.tour_areas(id) ON DELETE CASCADE,
    object_key VARCHAR(1000) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    content_type VARCHAR(120) NOT NULL,
    size_bytes BIGINT NOT NULL,
    upload_id VARCHAR(1024),
    via_link BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX floor_videos_area_idx ON public.floor_videos(area_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.floor_videos TO backend_db_user;
GRANT USAGE ON SEQUENCE public.floor_videos_id_seq TO backend_db_user;

-- A gallery link may now work for good: no expiry date.
ALTER TABLE public.gallery_links ALTER COLUMN expires_at DROP NOT NULL;
