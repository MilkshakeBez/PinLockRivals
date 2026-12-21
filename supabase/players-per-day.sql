-- Pin Lock Rivals: unique players per day (UK date), for a chart in Supabase.
-- Counts everyone who started a race that day: bot races, live rival races and the training race.
-- Days before 20/12/2026 come from crew_days (the old crew game, which saved every play there).
select left(day, 10)::date as day,
       count(distinct uid)  as players
from (
  select day, uid from public.plays
  union all
  select day, uid from public.crew_days
) as everyone
where left(day, 10)::date >= current_date - 30
group by 1
order by 1;
