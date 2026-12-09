-- Review emails: one row per mail already handled, so each is sent once (workflow "Review mail").
-- kind: artist | show; status: the status that was mailed; round: the row's sent_at when it was sent for review.
create table if not exists public.review_mail (
  kind text not null check (kind in ('artist','show')),
  row_id uuid not null,
  status text not null,
  round text not null default '',
  how text not null default 'sent',
  sent_at timestamptz not null default now(),
  primary key (kind, row_id, status, round)
);
alter table public.review_mail enable row level security; -- no policies: only the service key reads or writes

-- never mail for what already exists
insert into public.review_mail (kind, row_id, status, round, how)
  select 'artist', id, status, coalesce(to_char(sent_at at time zone 'utc','YYYYMMDDHH24MISS'), ''), 'backfill' from public.artists where status in ('pending','changes','approved')
  on conflict do nothing;
insert into public.review_mail (kind, row_id, status, round, how)
  select 'show', id, status, coalesce(to_char(sent_at at time zone 'utc','YYYYMMDDHH24MISS'), ''), 'backfill' from public.virtual_shows where status in ('pending','changes','published')
  on conflict do nothing;
