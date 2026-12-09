-- 29.11.2026. The development platform (studio/desk/dev): tasks are filed by its eight sections, and each task carries
-- the check that makes it done. Widens work_items.area (every old value stays valid) and adds done_when. Nothing removed.
alter table public.work_items drop constraint if exists work_items_area_check;
alter table public.work_items add constraint work_items_area_check check (area in (
  'museum', 'shows', 'artists', 'lovers', 'system', 'nights', 'phones', 'work',   -- the platform's sections
  'art', 'tours', 'app', 'other'));                                              -- older values, read as artists, shows, system, work
alter table public.work_items add column if not exists done_when text not null default '';
