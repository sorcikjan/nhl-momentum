# Team page v2 — design

Approved 2026-11-27 on the Oilers prototype
(`.superpowers/brainstorm/…/team-page-oilers-v1.html`, rendered copy kept in
`docs/design/team-page-v2/`). User: "tenhle typ profilu pro tým je perfektní".

## Why

Team pages get the largest group of our Google impressions ("edmonton oilers
standings", "winnipeg jets standings", "sabres standings", "leafs stats",
"kraken record"…) at positions 45–95 with zero clicks. Today's page promises
"Standings" in its title and shows no standings, no record context, no
structured data. Goal: a page that answers those queries better than anyone at
the top, in the visual language of player profile v3.

## Goals

- Answer the query first: division standings, record, place in the
  conference/league, one dated sentence Google and AI assistants can quote.
- Look and behave like the player profile v3: team-colour hero, compact
  sticky header, tabs (Now / Schedule / Players), cards, every number with a
  comparison (league rank, average).
- All tabs server-rendered (Google reads them); Now is the default.
- No database reads: NHL API (cached) + the saved rankings (Heat, Team Heat).

## Non-goals / anti-goals

- No playoff odds, "playoff spot" claims or lines (deferred to ~March 2027).
- No club history, titles, arena trivia.
- No win probability on the page (predictions live in the DB); the next game
  links to its game page ("Preview & prediction ›") instead.
- Desktop is the same single column in the same order (house rule), tabs kept.

## Page

Title: `{Team} Standings, Stats & Schedule 2026–27`; description leads with
the dated sentence. H1 = team name in the hero, subtitle carries
"standings, stats & schedule".

**Now**
1. Four tiles: division place, points, record, goal difference (+ NHL rank).
2. Verdict sentence: place, gap to the team above/below, current run.
3. Where they stand — division table, team highlighted, links to every team;
   below: conference and league place.
4. The {division} race — points after each game, team orange, nearest rival
   light, others grey.
5. How they're playing — last 10 result tiles, home / road records, power
   ranking by form (Team Heat rank of 32, link to /hot/teams).
6. Compared to the league — 32-team bars for goals for / against a game,
   power play, penalty kill, with rank and league average.
7. Team leaders — points, goals, assists, goalie wins (photo, link).
8. Who's hot — top 3 by Heat (photo, bar, value).
9. Out of the lineup — roster players not in the last game(s): "missed N
   games" / "no games this season". The NHL API gives no injury reasons;
   we don't invent them.
10. Next game strip with a link to the game page.
11. {Team} by country — players born in our nation-page countries, linked.
12. Quick answers — standings, record, top scorer, next game (FAQPage).

**Schedule** — next 5 games, last 10 results (each linked to its game page).

**Players** — "{Team} player stats 2026–27": number, name, position, GP,
G, A, P, Heat for every skater; goalies GP, W, SV%, GAA.

## Structured data

`SportsTeam` (name, sport, league, logo, url), `BreadcrumbList`
(NHL › {division} › team), `FAQPage` from the quick answers.

## Left to the builder

Component split, data shapes, caching details, empty states (preseason, a
team with no games yet).
