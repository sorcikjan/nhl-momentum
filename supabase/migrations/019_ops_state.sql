-- Pipeline-computed JSON that pages read whole (first: the defensive ranking,
-- /hot/defense), moved from Netlify Blobs on 2026-12-09: Blobs reads and writes
-- from the site's functions timed out for days (the same failure that moved
-- articles in 018). A few keys, written 1-3 times a day by the pipeline; pages
-- read one row per render and are cached, so the database barely notices.
--
--   defense/state-<season>  running per-player state (lib/defense.ts)
--   defense/view            the finished ranking the page shows
create table if not exists ops_state (
  key        text primary key,
  value      jsonb not null,
  saved_at   timestamptz not null default now()
);

-- Only the service role (pipeline and server renders) reads or writes.
alter table ops_state enable row level security;
