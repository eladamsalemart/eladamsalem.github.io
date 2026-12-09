-- 29.11.2026. Additive only. "Improve / Keep" notes: a small control on every screen of the app, for the first groups of real
-- artists and art lovers. One row per note: what to fix (improve) or what to preserve (keep), on which screen, by whom.
-- Insert only by a signed-in person, for themself, 1..2000 characters. Only an admin reads or changes them (the Lab).
-- `role` is not trusted from the phone: a trigger copies it from the person's own profile row.
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('improve', 'keep')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  screen text not null check (char_length(screen) between 1 and 300),   -- location.hash, and the open window or sheet if any
  window_name text check (char_length(window_name) <= 120),
  role text check (role in ('artist', 'lover')),
  viewport text check (char_length(viewport) <= 40),
  user_agent text check (char_length(user_agent) <= 400),
  app_version text check (char_length(app_version) <= 60)
);
create index if not exists feedback_created on public.feedback (created_at desc);
alter table public.feedback enable row level security;

drop policy if exists feedback_insert_own on public.feedback;
create policy feedback_insert_own on public.feedback for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists feedback_admin_read on public.feedback;
create policy feedback_admin_read on public.feedback for select to authenticated using ((select public.is_admin()));
drop policy if exists feedback_admin_update on public.feedback;
create policy feedback_admin_update on public.feedback for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create or replace function public.feedback_fill() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.role := (select p.role from public.profiles p where p.id = new.user_id and p.role in ('artist', 'lover'));
  return new;
end $$;
revoke execute on function public.feedback_fill() from anon, authenticated, public;
drop trigger if exists feedback_fill on public.feedback;
create trigger feedback_fill before insert on public.feedback for each row execute function public.feedback_fill();

revoke all on public.feedback from anon;
grant insert on public.feedback to authenticated;
grant select, update on public.feedback to authenticated;
