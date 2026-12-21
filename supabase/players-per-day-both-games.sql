-- Players per day for both games in the shared Supabase project (Pin Lock Rivals and Big Link), UK dates.
-- Paste into Supabase → SQL Editor and click Run, then switch the results to Chart:
-- x = day, y = pin_lock_rivals and big_link (one line per game).
-- Pin Lock Rivals counts everyone who started a race that day (bot, live rival and training races).
-- Big Link counts everyone who finished that day's puzzle (puzzle #1 was 09/11/2026).
with days as (
  select generate_series(current_date - 30, current_date, interval '1 day')::date as day
),
pin as (
  select left(day, 10)::date as day, count(distinct uid) as players
  from (select day, uid from public.plays union all select day, uid from public.crew_days) as everyone
  group by 1
),
link as (
  select date '2026-11-09' + (puzzle_no - 1) as day, count(*) as players
  from public.results
  group by 1
)
select d.day,
       coalesce(pin.players, 0)  as pin_lock_rivals,
       coalesce(link.players, 0) as big_link
from days d
left join pin  on pin.day  = d.day
left join link on link.day = d.day
order by d.day;
