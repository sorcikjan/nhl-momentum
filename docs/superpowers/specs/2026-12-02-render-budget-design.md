# Render budget: fewer page renders after the daily pipeline

Date: 2026-12-02. Status: agreed with the user 2026-12-02, implemented (see "As built").

## Why

Netlify credits ran out on 1 Dec 2026, day 13 of the billing month (starts on the 18th).
Function compute was 77 % of the bill: 123 GB-h, about 59 credits a day after the
25 Nov fixes, against a budget of about 20 a day for compute.

Function compute is page renders waiting on the free Supabase instance. Measured over
16 h on 1–2 Dec (`/api/debug/load?hours=16`, seconds of DB wait by route):

| Route | DB wait | Queries |
|---|---|---|
| `/players/[id]/[slug]` | 3,294 s | 4,839 |
| `/games/[id]/[slug]` | 2,000 s | 2,073 |
| `/api/ingest/daily` (pipeline) | 427 s | 2,037 |
| `/players/.../opengraph-image` | 404 s | 639 |
| `/api/ingest/predictions-backfill` | 280 s | 1,241 |
| everything else | < 700 s | |

Player and game pages are 2/3 of the DB time.

## What the numbers say

Pages are ISR: rendered once, then served from cache until something marks them stale.
So the number of renders is set by how often pages are marked stale, not by traffic
(crawlers ask for every page every day anyway).

The 08:00 daily pipeline ends with `revalidate: 'full'` (`app/api/revalidate/route.ts`).
It marks **every** player, team and game page stale, plus all NHL API answers (`NHL_TAG`).
The crawl that follows re-renders about 900 player, 32 team and 440 game pages every day.

- **Old game pages never change.** A game that ended days ago shows the same box score,
  stars, story and Heat impact forever. About 420 of the 440 game pages re-render
  daily for nothing.
- **Player pages** change for players who played (the post-game worker already marks
  those). Players who didn't play only change because their *rank* among others moves.
  The full sweep exists for that one reason ("ranks on every player page move once a day").

## Correction to the earlier idea

On 1 Dec I proposed precomputing player and game page data into Netlify Blobs. The
measurement above changes that: pages already render about once per change. Precomputing
would move the same work into the pipeline (also billed compute, also the same DB)
instead of removing it. It only pays off once the work is redundant, and the biggest
redundancy is the daily full sweep. Blobs stays a later option (see below).

## Proposal

1. **Daily 08:00 run: no full sweep.** It sends `{ scope: 'summary' }` like the other
   runs. League-wide pages (home, rankings, hot, standings, nations) still refresh.
   Players who played and their games and teams are already refreshed by the post-game
   worker, game by game.
2. **A weekly full sweep, Monday 08:00 run only**, as the backstop for ranks of players
   who haven't played, team pages and NHL API answers (injuries, career, bio).
3. **Finished games older than 2 days are never marked stale**, not even by the weekly
   sweep: the full sweep stops calling `revalidatePath('/games/[id]/[slug]', 'page')`
   and instead marks only games from the last 2 days by id (`game:<id>` tags already
   exist). A one-off manual sweep stays possible for fixes.
4. **The player OG image reads the same cached view as the page** instead of its own
   queries, if that's a small change. If it isn't, skip it (it's about 5 %).

### Expected effect (estimate, to verify)

- Game pages: about 15–25 renders a day instead of about 440.
- Player pages: about 300–450 a day (who played) instead of about 900.
- Page DB wait down by roughly half to two thirds, compute toward ~25–30 credits a day.
  Verified by the same `/api/debug/load` breakdown 2–3 days after deploy, and the
  Netlify usage page.

### What the user gives up

A player who hasn't played can show a rank that's 1–2 days old (e.g. "#14 in Heat" while
he has slipped to #16), until his next game or the Monday sweep. His own numbers are
always right, because they change only when he plays. **This is the one decision for
the user.**

## Not doing now

- **Blobs precompute:** revisit if compute is still over budget after this, or when
  traffic (not crawlers) becomes the main cause of renders.
- **Supabase Pro:** the user wants to stay on free; not needed for this.

## Deploy

One deploy, together with 59b9b43 (health check fix). This billing month already has
13 pushes (Netlify counts 16 deploys) against the new cap of 8. This change saves more
credits than the deploy costs, so it goes out as the one exception. After it, only P0
until 18 Dec.

## Tests

- `/api/revalidate`: summary scope from the 08:00 run; a full sweep no longer marks all
  game pages; recent games are marked by tag.
- The weekly rule (Monday) as a pure, tested function, like `inDailyRunWindow`.

## As built (2026-12-02)

The user agreed and set the rules; they are the header of `lib/sweep-policy.ts`:

- A player's own numbers are current: refreshed after each of his games, and by the
  08:00 run for every team that played the night before.
- Ranks, percentiles and radar can lag until his next game, **at most 7 days**.
- League-wide pages refresh every run; they hold the authoritative rank.
- No player, team or game page is older than 7 days.

Differences from the proposal above, found while building:

- **08:00 runs a new scope `daily`** (not `summary`): summary plus the players and
  teams that played the night before (ET), because the 08:00 run recalculates their
  metrics after the post-game worker did.
- **Old game pages refresh weekly, not never.** Game pages carry the `pipeline` and
  `NHL_TAG` tags and had a 1-day backstop, so they re-rendered daily even without the
  full sweep. The backstop is now 7 days (like player and team pages) and the Monday
  full sweep refreshes them too: ~440 renders a week instead of a day.
- **OG image change skipped** (small share, separate render path).
- **pipeline-health** reports `FULL SWEEP: ...` when the last full sweep, recorded in
  Blobs (`ops` / `revalidate/last-full`), is older than 8 days.
- `/rankings` got `alternates.canonical` (Bing flagged `?pos=` filters as duplicates).
