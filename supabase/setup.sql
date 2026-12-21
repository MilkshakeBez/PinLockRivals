-- Pin Lock Rivals: online rival races on Supabase.
-- Paste all of this into Supabase → SQL Editor → New query, and click Run. Safe to run again.
--
-- What it sets up:
--   crew_members  one row per player in a race room (2 at most: you and your rival)
--   crew_days     one row per player per race (the day, or the day plus .r1-.r3 for rematches):
--                 attempts, pins set, status, tier, feedback and timings (never the pin heights)
--   plays         one row per player per race, bot races and training included: the day, the kind of race,
--                 the result and how many attempts. Used for the "players per day" chart. Never the pin heights.
-- Who is online and who has tapped Ready uses Realtime presence, so nothing is stored for that.
-- Rules (row level security):
--   - players only ever write their own rows
--   - you can only see a crew you are in
--   - anyone can ask how many players a crew has (to join it), but not who they are

-- ---------- tables ----------
create table if not exists public.crew_members (
  code       text        not null check (code ~ '^CREW-[2-9A-HJKMNP-Z]{4}$'),
  uid        uuid        not null default auth.uid(),
  name       text        not null check (char_length(name) between 1 and 16),
  joined_at  timestamptz not null default now(),
  primary key (code, uid)
);

create table if not exists public.crew_days (
  code    text    not null check (code ~ '^CREW-[2-9A-HJKMNP-Z]{4}$'),
  day     text    not null check (day ~ '^\d{4}-\d{2}-\d{2}(\.r[1-3])?$'),
  uid     uuid    not null default auth.uid(),
  name    text    not null check (char_length(name) between 1 and 16),
  turn    int     not null default 0 check (turn between 0 and 6),
  "set"   int     not null default 0 check ("set" between 0 and 5),
  status  text    not null default 'play' check (status in ('play', 'won', 'lost')),
  tier    text             check (tier in ('kingpin', 'elite', 'specialist', 'rookie')),
  f       jsonb   not null default '[]'::jsonb check (jsonb_typeof(f) = 'array' and jsonb_array_length(f) <= 6),
  updated_at timestamptz not null default now(),
  primary key (code, day, uid)
);

create table if not exists public.plays (
  uid        uuid        not null default auth.uid(),
  day        text        not null check (day ~ '^\d{4}-\d{2}-\d{2}(\.r[1-3])?$'),
  mode       text        not null check (mode in ('bot', 'friend', 'training')),
  result     text                 check (result in ('win', 'lose', 'draw')),
  attempts   int         not null default 0 check (attempts between 0 and 5),
  updated_at timestamptz not null default now(),
  primary key (uid, day, mode)
);

-- ---------- upgrades for projects set up before rival races (safe to run again) ----------
-- rematches are stored as the day plus .r1, .r2 or .r3
alter table public.crew_days drop constraint if exists crew_days_day_check;
alter table public.crew_days add constraint crew_days_day_check check (day ~ '^\d{4}-\d{2}-\d{2}(\.r[1-3])?$');

-- ---------- helpers (run with owner rights so the rules below don't loop) ----------
create or replace function public.is_crew_member(c text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.crew_members where code = c and uid = auth.uid());
$$;

create or replace function public.crew_size(c text)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.crew_members where code = c;
$$;

-- a race room never goes over 2, even if two people join at the same moment
create or replace function public.crew_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.code));
  if (select count(*) from public.crew_members where code = new.code and uid <> new.uid) >= 2 then
    raise exception 'crew full' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists crew_limit on public.crew_members;
create trigger crew_limit before insert on public.crew_members
  for each row execute function public.crew_limit();

revoke all on function public.is_crew_member(text), public.crew_size(text), public.crew_limit() from public, anon;
grant execute on function public.is_crew_member(text), public.crew_size(text) to authenticated;

-- ---------- rules ----------
alter table public.crew_members enable row level security;
alter table public.crew_days    enable row level security;
alter table public.plays        enable row level security;

drop policy if exists "see my crews"       on public.crew_members;
drop policy if exists "add myself"         on public.crew_members;
drop policy if exists "rename myself"      on public.crew_members;
drop policy if exists "leave"              on public.crew_members;
drop policy if exists "see my crew's days" on public.crew_days;
drop policy if exists "post my progress"   on public.crew_days;
drop policy if exists "update my progress" on public.crew_days;
drop policy if exists "see my plays"       on public.plays;
drop policy if exists "count my play"      on public.plays;
drop policy if exists "update my play"     on public.plays;

create policy "see my crews"  on public.crew_members for select to authenticated using (uid = auth.uid() or public.is_crew_member(code));
create policy "add myself"    on public.crew_members for insert to authenticated with check (uid = auth.uid());
create policy "rename myself" on public.crew_members for update to authenticated using (uid = auth.uid()) with check (uid = auth.uid());
create policy "leave"         on public.crew_members for delete to authenticated using (uid = auth.uid());

create policy "see my crew's days" on public.crew_days for select to authenticated using (uid = auth.uid() or public.is_crew_member(code));
create policy "post my progress"   on public.crew_days for insert to authenticated
  with check (uid = auth.uid() and public.is_crew_member(code));
create policy "update my progress" on public.crew_days for update to authenticated
  using (uid = auth.uid()) with check (uid = auth.uid() and public.is_crew_member(code));

-- players can only add and see their own plays; the chart reads them from the SQL Editor, which sees everything
create policy "see my plays"   on public.plays for select to authenticated using (uid = auth.uid());
create policy "count my play"  on public.plays for insert to authenticated with check (uid = auth.uid());
create policy "update my play" on public.plays for update to authenticated using (uid = auth.uid()) with check (uid = auth.uid());

revoke all on public.crew_members, public.crew_days, public.plays from anon;
grant select, insert, update, delete on public.crew_members to authenticated;
grant select, insert, update         on public.crew_days    to authenticated;
grant select, insert, update         on public.plays        to authenticated;

-- ---------- live updates ----------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'crew_members') then
      alter publication supabase_realtime add table public.crew_members;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'crew_days') then
      alter publication supabase_realtime add table public.crew_days;
    end if;
  end if;
end $$;
