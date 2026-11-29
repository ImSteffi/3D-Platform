-- Each person's own profile photo: the original image in storage (avatar_key) and how it sits in the round frame
-- (avatar_frame: position, zoom, rotation, flips, filter and adjustments, as JSON). The image is never cut, so it can be
-- moved again later.
ALTER TABLE public.users ADD COLUMN avatar_key VARCHAR(300);
ALTER TABLE public.users ADD COLUMN avatar_frame VARCHAR(2000);
GRANT UPDATE (avatar_key, avatar_frame) ON public.users TO backend_db_user;
