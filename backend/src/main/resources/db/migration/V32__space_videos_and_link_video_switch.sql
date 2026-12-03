-- A video can belong to the whole space instead of one floor (a customer who only has a video, no floors yet).
-- Every video now names its space; area_id stays set for a floor's video and is null for the space's own.
ALTER TABLE public.floor_videos ADD COLUMN tour_request_id BIGINT REFERENCES public.tour_requests(id) ON DELETE CASCADE;
UPDATE public.floor_videos v SET tour_request_id = a.tour_request_id FROM public.tour_areas a WHERE a.id = v.area_id;
ALTER TABLE public.floor_videos ALTER COLUMN tour_request_id SET NOT NULL;
ALTER TABLE public.floor_videos ALTER COLUMN area_id DROP NOT NULL;
CREATE INDEX floor_videos_space_idx ON public.floor_videos(tour_request_id);

-- The team chooses per link whether whoever holds it may upload videos. Off unless turned on.
ALTER TABLE public.gallery_links ADD COLUMN videos BOOLEAN NOT NULL DEFAULT FALSE;
