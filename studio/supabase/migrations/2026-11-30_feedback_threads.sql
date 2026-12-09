-- 30.11.2026. Additive only. Notes carry a screenshot and the exact place; the owner replies, the sender sees the reply.
alter table public.feedback add column if not exists shot_path text check (shot_path is null or char_length(shot_path) <= 200);
alter table public.feedback add column if not exists cam jsonb;            -- inside a 3D space: {pos:[x,y,z], look:[x,y,z], fov}
alter table public.feedback add column if not exists status text not null default 'open';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'feedback_status_check') then
    alter table public.feedback add constraint feedback_status_check check (status in ('open', 'done', 'archived'));
  end if;
end $$;
-- the sender reads their own notes (to show the thread); only admins change them (status)
drop policy if exists feedback_read_own on public.feedback;
create policy feedback_read_own on public.feedback for select to authenticated using (user_id = (select auth.uid()));

create table if not exists public.feedback_replies (
  id bigint generated always as identity primary key,
  feedback_id bigint not null references public.feedback (id) on delete cascade,
  author text not null check (author in ('owner', 'user')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
create index if not exists feedback_replies_fb on public.feedback_replies (feedback_id, created_at);
alter table public.feedback_replies enable row level security;
drop policy if exists fbr_read on public.feedback_replies;
create policy fbr_read on public.feedback_replies for select to authenticated using (
  (select public.is_admin()) or exists (select 1 from public.feedback f where f.id = feedback_id and f.user_id = (select auth.uid())));
drop policy if exists fbr_insert_owner on public.feedback_replies;
create policy fbr_insert_owner on public.feedback_replies for insert to authenticated with check (author = 'owner' and (select public.is_admin()));
drop policy if exists fbr_insert_user on public.feedback_replies;
create policy fbr_insert_user on public.feedback_replies for insert to authenticated with check (
  author = 'user' and exists (select 1 from public.feedback f where f.id = feedback_id and f.user_id = (select auth.uid())));
drop policy if exists fbr_seen on public.feedback_replies;
create policy fbr_seen on public.feedback_replies for update to authenticated using (
  (select public.is_admin()) or exists (select 1 from public.feedback f where f.id = feedback_id and f.user_id = (select auth.uid())))
  with check ((select public.is_admin()) or exists (select 1 from public.feedback f where f.id = feedback_id and f.user_id = (select auth.uid())));
revoke all on public.feedback_replies from anon;
grant select, insert on public.feedback_replies to authenticated;
grant update (seen_at) on public.feedback_replies to authenticated;

-- the screenshots: a private bucket, one folder per person (<uid>/<file>.jpg); the author writes there, admins read
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feedback', 'feedback', false, 2097152, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg'];
drop policy if exists feedback_shot_insert on storage.objects;
create policy feedback_shot_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'feedback' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists feedback_shot_read on storage.objects;
create policy feedback_shot_read on storage.objects for select to authenticated using (
  bucket_id = 'feedback' and ((select public.is_admin()) or (storage.foldername(name))[1] = (select auth.uid())::text));
drop policy if exists feedback_shot_delete on storage.objects;
create policy feedback_shot_delete on storage.objects for delete to authenticated using (bucket_id = 'feedback' and (select public.is_admin()));
