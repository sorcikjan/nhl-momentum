// Shared data-fetching functions used by both API routes and server components.
// Pages should call these directly — never fetch their own API over HTTP.

import { supabaseAdmin } from '@/lib/supabase';
import { computedResult, saveComputed, sharedResult } from '@/lib/db-fallback';
import { recordEvent } from '@/lib/load-log';
import { buildSearchIndex } from '@/lib/search';
import { pregameKeyPlayers, type KeyPlayer } from '@/lib/key-players';
import { cardPlayers, type GameCardData } from '@/lib/game-card';
import { currentSeasonRows } from '@/lib/player-profile';
import { currentSeason, getGamesByDate, getGameBoxscore, getGamePlayByPlay, getStandings, getTeamSeasonStats, getSeasonDates } from '@/lib/nhl-api';
export { deriveOutStatus, daysAgo } from '@/lib/player-status';
import { processPlayByPlay } from '@/lib/play-by-play';
import { ppmToHeat } from '@/lib/heat';
import { pacePct } from '@/lib/player-row';
import { teamHeatByTeam } from '@/lib/team-heat';
import { peerFromSnapshot, type Peer } from '@/lib/profile-context';

// NHL CDN logo URL — works for all 32 teams
export function teamLogoUrl(abbrev: string) {
  return `https://assets.nhle.com/logos/nhl/svg/${abbrev}_light.svg`;
}

let _modelVersionCache: { version: string; ts: number } | null = null;
let _playoffTeamsCache: { teams: Set<number>; ts: number } | null = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _leagueAveragesCache: { data: any; ts: number } | null = null;

// Returns the active model version string.
// Module-level cache avoids a DB round trip on every request that touches predictions.
export async function latestModelVersion(): Promise<string> {
  const now = Date.now();
  if (_modelVersionCache && now - _modelVersionCache.ts < 5 * 60_000) {
    return _modelVersionCache.version;
  }
  const { data } = await supabaseAdmin
    .from('model_versions')
    .select('version')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();
  const version = data?.version ?? 'v1.9';
  _modelVersionCache = { version, ts: now };
  return version;
}

// ─── League Averages ──────────────────────────────────────────────────────────

export async function fetchLeagueAverages() {
  const now = Date.now();
  if (_leagueAveragesCache && now - _leagueAveragesCache.ts < 30 * 60_000) {
    return _leagueAveragesCache.data;
  }
  const result = await sharedResult('league-averages', 30 * 60_000, buildLeagueAverages);
  _leagueAveragesCache = { data: result, ts: now };
  return result;
}

async function buildLeagueAverages() {
  // Latest snapshot per active skater.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await latestSnapshotRows<any>(`
      player_id, season_ppm, momentum_ppm,
      season_goals, season_games, season_assists, season_shooting_pct,
      season_plus_minus, energy_bar,
      players!inner(position_code)
    `, q => q.eq('players.is_active', true).neq('players.position_code', 'G'));

  // Deduplicate to latest per player
  const seen = new Set<number>();
  const latest = (data ?? []).filter(r => {
    if (seen.has(r.player_id)) return false;
    seen.add(r.player_id);
    return true;
  });

  const n = latest.length || 1;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const avg = (fn: (r: any) => number) => latest.reduce((s, r) => s + fn(r), 0) / n;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const percentile = (vals: number[], p: number) => {
    const sorted = [...vals].sort((a, b) => a - b);
    const idx = (p / 100) * (sorted.length - 1);
    const lo = Math.floor(idx), hi = Math.ceil(idx);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gPG  = latest.map((r: any) => (r.season_goals   ?? 0) / Math.max(1, r.season_games ?? 1));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const aPG  = latest.map((r: any) => (r.season_assists  ?? 0) / Math.max(1, r.season_games ?? 1));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pmPG = latest.map((r: any) => (r.season_plus_minus ?? 0) / Math.max(1, r.season_games ?? 1));

  const result = {
    seasonPpm:      avg(r => r.season_ppm ?? 0),
    momentumPpm:    avg(r => r.momentum_ppm ?? 0),
    goalsPerGame:   avg(r => (r.season_goals ?? 0) / Math.max(1, r.season_games ?? 1)),
    assistsPerGame: avg(r => (r.season_assists ?? 0) / Math.max(1, r.season_games ?? 1)),
    shootingPct:    avg(r => r.season_shooting_pct ?? 0),
    energyBar:      avg(r => r.energy_bar ?? 100),
    playerCount:    n,
    // 95th/5th percentile per-game rates for chart range bands
    p95GoalsPerGame:       percentile(gPG,  95),
    p5GoalsPerGame:        percentile(gPG,   5),
    p95AssistsPerGame:     percentile(aPG,  95),
    p5AssistsPerGame:      percentile(aPG,   5),
    p95PlusMinusPerGame:   percentile(pmPG, 95),
    p5PlusMinusPerGame:    percentile(pmPG,  5),
  };
  return result;
}

// ─── Position peers (player profile context) ─────────────────────────────────

// Every active skater's season in one compact row, for the profile's
// comparisons (average at his position, rank, leader, percentiles). One build
// per 30 min shared across instances: 800 profile pages, one snapshot read.
let _peersCache: { value: Peer[]; ts: number } | null = null;
export async function fetchPeers(): Promise<Peer[]> {
  if (_peersCache && Date.now() - _peersCache.ts < 30 * 60_000) return _peersCache.value;
  const value = await sharedResult('peers', 30 * 60_000, async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await latestSnapshotRows<any>(
      'player_id, season_games, season_goals, season_assists, season_points, season_shots, season_toi_sec, season_plus_minus, season_pp_points, momentum_ppm, energy_bar, players!inner(last_name, position_code, is_active, teams(abbrev))',
      q => q.eq('players.is_active', true).neq('players.position_code', 'G'),
    );
    const seen = new Set<number>();
    return rows.filter(r => !seen.has(r.player_id) && !!seen.add(r.player_id)).map(peerFromSnapshot);
  });
  _peersCache = { value, ts: Date.now() };
  return value;
}

// ─── Out Status ───────────────────────────────────────────────────────────────


// ─── Rankings ─────────────────────────────────────────────────────────────────

// Rankings are built from the same data for the homepage, /rankings, /hot,
// /welcome, game pages and the share cards. They change only when the pipeline
// or a finished game writes, so /api/revalidate rebuilds them (refreshRankings)
// and pages read the saved result. A page builds only if nothing usable is
// saved (see computedResult); 3 h covers the gap between game finishes.
const RANKINGS_MAX_AGE_MS = 3 * 60 * 60_000;

export function fetchRankings() {
  return computedResult('rankings', RANKINGS_MAX_AGE_MS, checkedRankings);
}

export async function refreshRankings() {
  const value = await checkedRankings();
  await saveComputed('rankings', value);
  return { skaters: value.totalSkaters };
}

// A build during a database hiccup can come back nearly empty; saved, it would
// stand until the next pipeline run. Fail instead, so the last good one stays.
// (30, not more: in a playoff final only two teams' skaters are ranked.)
async function checkedRankings() {
  const t0 = Date.now();
  const value = await buildRankings();
  recordEvent('rankings build', Date.now() - t0);
  if (value.totalSkaters < 30) throw new Error(`rankings look incomplete (${value.totalSkaters} skaters)`);
  return value;
}

// Missed this many of his team's games in a row: out, not hot.
export const MISSED_OUT = 3;
export const isSidelined = (missed: number | null | undefined) => (missed ?? 0) >= MISSED_OUT;

async function buildRankings() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await latestSnapshotRows<any>(`
      player_id, momentum_rank, composite_ppm, momentum_ppm, season_ppm,
      breakout_delta, energy_bar,
      momentum_games, momentum_goals, momentum_assists, momentum_points,
      momentum_shooting_pct, momentum_toi_sec,
      season_games, season_goals, season_assists, season_points,
      season_shooting_pct, season_toi_sec,
      sos_coefficient, calculated_at,
      players (
        id, first_name, last_name, position_code, team_id,
        headshot_url, injury_status, sweater_number, in_minors, birth_country, is_active,
        teams ( id, abbrev, name )
      )
    `);

  const seen = new Set<number>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const latest = (data as any[] ?? []).filter((row: any) => {
    if (seen.has(row.player_id)) return false;
    seen.add(row.player_id);
    // Players dropped from every NHL roster keep their last snapshot — exclude them.
    return row.players?.is_active !== false;
  });

  // During playoffs, only show players whose team is still active.
  const playoffTeams = await fetchPlayoffActiveTeams();
  const isPlayoffs = playoffTeams.size > 0;

  // Layer 1 stability: require a meaningful seasonal baseline — 10 games once
  // the season is established. Early in the season nobody has 10 games yet, so a
  // fixed floor would empty the lists (or leave only players carried over from
  // last season, i.e. the ones not playing). Scale the floor to ~60% of the
  // games teams have played so far, capped at 10.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  // 90th percentile rather than max, so one stale carried-over snapshot can't reset it.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gamesSorted = latest.map((r: any) => r.season_games ?? 0).sort((a: number, b: number) => a - b);
  const typicalSeasonGames = gamesSorted[Math.floor(gamesSorted.length * 0.9)] ?? 0;
  const seasonGamesFloor = Math.min(10, Math.max(1, Math.ceil(typicalSeasonGames * 0.6)));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const skaters = latest.filter((r: any) =>
    r.players?.position_code !== 'G' &&
    (r.season_games ?? 0) >= seasonGamesFloor &&
    (!isPlayoffs || playoffTeams.has(r.players?.team_id))
  );

  // Rank globally by composite_ppm at query time — stored momentum_rank is only
  // valid within each ingest batch and cannot be trusted for cross-batch ordering.
  const sortedSkaters = [...skaters].sort((a, b) => (b.composite_ppm ?? 0) - (a.composite_ppm ?? 0));
  sortedSkaters.forEach((s, i) => { s.momentum_rank = i + 1; });

  const top100 = sortedSkaters.slice(0, 100);
  // 20 deep: the homepage skips the ones already on the Heat list.
  const breakoutWatch = [...skaters]
    .sort((a, b) => (b.breakout_delta ?? 0) - (a.breakout_delta ?? 0))
    .slice(0, 20);
  const coolingWatch = [...skaters]
    .filter((r: any) => (r.breakout_delta ?? 0) < 0)
    .sort((a, b) => (a.breakout_delta ?? 0) - (b.breakout_delta ?? 0))
    .slice(0, 10);
  // Layer 2: momentum window floor — at least 3 of last 5 games played.
  const heatOrder = [...skaters]
    .filter((r: any) => (r.momentum_games ?? 0) >= 3)
    .sort((a, b) => (b.momentum_ppm ?? 0) - (a.momentum_ppm ?? 0));
  // The Heat Index: top 50 (homepage shows 9, /hot all of them). Filled in
  // below, once games missed are known.
  let momentumLeaderSkaters: typeof heatOrder = [];
  // Each team's hottest skater ("who's hot on my team").
  let hottestByTeam: typeof heatOrder = [];
  // player id → place in Heat, top 100 (the rank badges stop at 100).
  let heatRankByPlayer: Record<number, number> = {};
  const rankHeat = (order: typeof heatOrder) => {
    momentumLeaderSkaters = order.slice(0, 50);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    heatRankByPlayer = Object.fromEntries(order.slice(0, 100).map((r: any, i) => [r.player_id as number, i + 1]));
    hottestByTeam = [...new Map(order.filter((r: any) => r.players?.teams?.abbrev)
      .map((r: any) => [r.players.teams.abbrev as string, r] as const).reverse()).values()]
      .sort((a: any, b: any) => (b.momentum_ppm ?? 0) - (a.momentum_ppm ?? 0));
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const goalies = latest.filter((r: any) => r.players?.position_code === 'G');
  const momentumLeaderGoalies = [...goalies]
    .sort((a, b) => (b.momentum_ppm ?? 0) - (a.momentum_ppm ?? 0))
    .slice(0, 5);

  // Compute last-played date AND consecutive games missed for all skaters.
  // Strategy: (1) get last game_id per player from game_player_stats,
  // (2) fetch recent completed games for all teams, (3) for each player
  // count team games with game_id > player's last game_id.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const allSkaterIds = sortedSkaters.map((s: any) => s.player_id);
  // Top-100 player IDs for the sparkline history query (run in parallel below)
  const top100Ids = allSkaterIds.slice(0, 100);

  const sinceDate = new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10);

  // Step 1: recent completed games for all teams (the 45-day window the badges use).
  // NOTE: the games table PK is `id`, not `game_id`.
  const { data: recentTeamGames } = await supabaseAdmin
    .from('games')
    .select('id, game_date, home_team_id, away_team_id')
    .in('game_state', ['FINAL', 'OFF'])
    .gte('game_date', sinceDate)
    .order('id', { ascending: false })
    .limit(700);

  // Step 2: last game_id per player — only within that window. A player whose last
  // game is older counts every window game as missed either way, so nothing older
  // is needed. Unbounded, this was the database's single most expensive query
  // (~315ms × 22 chunks per rankings build — most of the free-tier CPU, Oct 2026);
  // bounded, the (player_id, game_id) index returns a handful of rows per player.
  // Step 2b: sparkline history for top-100 players (last ~6 snapshots each).
  const windowStartGid = (recentTeamGames ?? []).reduce((min, g) => Math.min(min, g.id), Infinity);
  const lastGameIdByPlayer = new Map<number, number>();
  const STAT_CHUNK = 50;

  const chunks: number[][] = [];
  for (let ci = 0; Number.isFinite(windowStartGid) && ci < allSkaterIds.length; ci += STAT_CHUNK) {
    chunks.push(allSkaterIds.slice(ci, ci + STAT_CHUNK));
  }
  // At most STAT_PARALLEL at once: all ~22 together held as many connections on
  // the free-tier instance, which runs at its memory limit (Nov 2026 outages).
  const STAT_PARALLEL = 4;
  const loadChunks = async () => {
    const out: { player_id: number; game_id: number }[][] = [];
    for (let i = 0; i < chunks.length; i += STAT_PARALLEL) {
      out.push(...await Promise.all(chunks.slice(i, i + STAT_PARALLEL).map(async chunk => {
        const { data } = await supabaseAdmin
          .from('game_player_stats')
          .select('player_id, game_id')
          .in('player_id', chunk)
          .gte('game_id', windowStartGid)
          .order('game_id', { ascending: false })
          .limit(1000);
        return data ?? [];
      })));
    }
    return out;
  };

  const [allChunkData, { data: rawSparklines }] = await Promise.all([
    loadChunks(),
    supabaseAdmin
      .from('player_metric_snapshots')
      .select('player_id, calculated_at, momentum_ppm')
      .in('player_id', top100Ids.length ? top100Ids : [-1])
      .order('calculated_at', { ascending: false })
      .limit(700),
  ]);

  for (const chunkStats of allChunkData) {
    for (const row of chunkStats) {
      if (!lastGameIdByPlayer.has(row.player_id)) lastGameIdByPlayer.set(row.player_id, row.game_id);
    }
  }

  // Group games by team_id
  const teamGameIds = new Map<number, number[]>(); // team_id → sorted game_ids desc
  for (const g of recentTeamGames ?? []) {
    for (const tid of [g.home_team_id, g.away_team_id]) {
      if (!teamGameIds.has(tid)) teamGameIds.set(tid, []);
      teamGameIds.get(tid)!.push(g.id);
    }
  }

  // Fetch game dates for last-played date lookup
  const lastGameIds = [...new Set(lastGameIdByPlayer.values())];
  const { data: lastGameDates } = lastGameIds.length
    ? await supabaseAdmin.from('games').select('id, game_date').in('id', lastGameIds)
    : { data: [] };
  const gameDateById = new Map((lastGameDates ?? []).map(g => [g.id, g.game_date as string]));

  // Step 3: attach last_played_date + consecutive_games_missed to each skater
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const s of sortedSkaters as Array<{ player_id: number; last_played_date?: string | null; consecutive_games_missed?: number; players: { team_id: number | null } }>) {
    const lastGid = lastGameIdByPlayer.get(s.player_id);
    s.last_played_date = lastGid ? (gameDateById.get(lastGid) ?? null) : null;
    const teamGids = teamGameIds.get(s.players?.team_id ?? 0) ?? [];
    // Count team games that happened after (higher game_id than) player's last game
    s.consecutive_games_missed = lastGid
      ? teamGids.filter(gid => gid > lastGid).length
      : teamGids.length; // never played → all recent team games = missed
  }

  // Heat is the last five games *played*: a player out injured keeps his old
  // Heat. "Hot right now" lists skip anyone who missed his team's last
  // MISSED_OUT games (Ehlers led at 85 while out since 22 Nov 2026).
  rankHeat(heatOrder.filter((r: any) => !isSidelined(r.consecutive_games_missed)));

  return {
    top100,
    totalSkaters: skaters.length,
    // Same 3-of-last-5 floor as the Heat leaders, so a team's number never
    // rests on players the rankings leave out.
    teamHeat: teamHeatByTeam(skaters
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((r: any) => (r.momentum_games ?? 0) >= 3)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((r: any) => ({ team: r.players?.teams?.abbrev ?? '', heat: ppmToHeat(r.momentum_ppm) }))),
    // abbrev → team id + name, for links from team-level numbers.
    teams: Object.fromEntries(skaters
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((r: any) => r.players?.teams?.abbrev)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((r: any) => [r.players.teams.abbrev, { id: r.players.teams.id as number, name: r.players.teams.name as string }])) as Record<string, { id: number; name: string }>,
    breakoutWatch,
    coolingWatch,
    heatRankByPlayer,
    // Every active skater's Heat, for numbers shown next to official stats.
    heatByPlayer: Object.fromEntries(latest
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((r: any) => r.players?.position_code !== 'G' && (r.momentum_games ?? 0) > 0)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((r: any) => [r.player_id as number, ppmToHeat(r.momentum_ppm)])) as Record<number, number>,
    // Every active skater's last five games (goals, assists, pace vs his
    // season), for pages that show form without reading each game log.
    formByPlayer: Object.fromEntries(latest
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((r: any) => r.players?.position_code !== 'G' && (r.momentum_games ?? 0) > 0)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((r: any) => [r.player_id as number, {
        games: r.momentum_games as number, goals: (r.momentum_goals ?? 0) as number, assists: (r.momentum_assists ?? 0) as number,
        pace: pacePct(r.momentum_ppm, r.season_ppm),
      }])) as Record<number, { games: number; goals: number; assists: number; pace: number | null }>,
    momentumLeaders: { skaters: momentumLeaderSkaters, goalies: momentumLeaderGoalies },
    // Skaters who missed their team's last MISSED_OUT games (injured, scratched,
    // in the minors): nation pages leave them out of "tonight".
    sidelined: (sortedSkaters as Array<{ player_id: number; consecutive_games_missed?: number }>)
      .filter(s => isSidelined(s.consecutive_games_missed)).map(s => s.player_id),
    hottestByTeam,
    sparklineSnapshots: (rawSparklines ?? []) as { player_id: number; calculated_at: string; momentum_ppm: number }[],
  };
}

// ─── Games ────────────────────────────────────────────────────────────────────

// Recent completed games from the DB — used on the homepage "Last Night" section.
// Returns up to `limit` games from the past `days` days, newest first.
// Also returns one prediction per game (active model preferred).
// Finished games between two dates (inclusive), for story listings: scores,
// highlight and three stars — no predictions.
export async function fetchFinishedGamesBetween(from: string, to: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return pageAll<any>((f, t) => supabaseAdmin
    .from('games')
    .select(`
      id, game_date, home_score, away_score, youtube_highlight_id, three_stars,
      home_team:teams!games_home_team_id_fkey(abbrev, name),
      away_team:teams!games_away_team_id_fkey(abbrev, name)
    `)
    .gte('game_date', from).lte('game_date', to)
    .in('game_state', ['FINAL', 'OFF'])
    .order('game_date', { ascending: false }).order('id')
    .range(f, t));
}

export async function fetchRecentCompletedGames(days = 3, limit = 20) {
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

  const { data: games } = await supabaseAdmin
    .from('games')
    .select(`
      id, game_date, home_score, away_score, game_state, youtube_highlight_id, three_stars,
      home_team:teams!games_home_team_id_fkey(id, abbrev, name),
      away_team:teams!games_away_team_id_fkey(id, abbrev, name)
    `)
    .gte('game_date', since)
    .in('game_state', ['FINAL', 'OFF'])
    .order('game_date', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);

  if (!games?.length) return { games: [], predMap: new Map() };

  const gameIds = games.map(g => g.id);
  const activeModel = await latestModelVersion();

  const { data: preds } = await supabaseAdmin
    .from('predictions')
    .select('game_id, home_win_probability, predicted_home_score, predicted_away_score, model_version, prediction_outcomes(correct_winner)')
    .in('game_id', gameIds)
    .order('created_at', { ascending: false });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const predMap = new Map<number, any>();
  for (const p of (preds ?? [])) {
    const existing = predMap.get(p.game_id);
    if (!existing || p.model_version === activeModel) predMap.set(p.game_id, p);
  }

  return { games, predMap };
}

// Number of games on today's schedule, for the header status pill — from the same
// NHL schedule the homepage slate uses, so the two always agree. Cached per server
// instance for 5 min (the header renders on every page).
let _todayCountCache: { date: string; count: number; ts: number } | null = null;
export async function fetchTodayGameCount(): Promise<number> {
  // Eastern date, like the schedule (a UTC date rolls over during evening games).
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  if (_todayCountCache && _todayCountCache.date === today && Date.now() - _todayCountCache.ts < 5 * 60_000) {
    return _todayCountCache.count;
  }
  const games = await getGamesByDate(today);
  _todayCountCache = { date: today, count: games.length, ts: Date.now() };
  return games.length;
}

// The /schedule response carries the date on the day, not on each game, so a
// 9 PM ET game (01:00 UTC next day) would otherwise look like tomorrow's.
export function withScheduleDates<T extends { id: number; gameDate?: string }>(dates: string[], gamesByDate: T[][]): (T & { gameDate: string })[] {
  return gamesByDate.flatMap((games, i) => games.map(g => ({ ...g, gameDate: g.gameDate ?? dates[i] })));
}

// Same shape as fetchGames but across several dates in one round of calls —
// used by the schedule page's Today / Tomorrow / This week views. The NHL
// schedule endpoint is per-date, so we still fan out one call per date, but
// the DB reads (predictions/odds) are batched into a single query each.
export async function fetchGamesRange(dates: string[]) {
  const activeModel = await latestModelVersion();
  const gamesByDate = await Promise.all(dates.map(d => getGamesByDate(d)));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const games = withScheduleDates(dates, gamesByDate as any[][]) as any[];
  const gameIds = games.map(g => g.id);

  if (gameIds.length === 0) {
    return { games: [], predictions: [], odds: [], topHeatByGameTeam: new Map(), keyPlayersByGameTeam: new Map<string, KeyPlayer[]>() };
  }

  const [{ data: allPredictions }, { data: odds }] = await Promise.all([
    supabaseAdmin
      .from('predictions')
      .select('*, prediction_outcomes(*)')
      .in('game_id', gameIds)
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('external_odds')
      .select('*')
      .in('game_id', gameIds)
      .order('fetched_at', { ascending: false }),
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const predByGame = new Map<number, any>();
  for (const p of (allPredictions ?? [])) {
    const existing = predByGame.get(p.game_id);
    if (!existing || p.model_version === activeModel) {
      predByGame.set(p.game_id, p);
    }
  }
  const predictions = Array.from(predByGame.values());

  // Per-team key players and top Heat — from the same pre-game skater
  // snapshots the prediction model itself uses as input.
  const { data: snapshots } = await supabaseAdmin
    .from('game_team_snapshots')
    .select('game_id, is_home, skater_snapshots')
    .in('game_id', gameIds);

  const topHeatByGameTeam = new Map<string, number>(); // `${gameId}-${isHome}` → highest compositePpm
  // `${gameId}-${isHome}` → the game page's three key players (photos filled by callers).
  const keyPlayersByGameTeam = new Map<string, KeyPlayer[]>();
  for (const snap of snapshots ?? []) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const skaters = (snap.skater_snapshots as any[]) ?? [];
    if (!skaters.length) continue;
    const game = games.find(g => g.id === snap.game_id);
    const teamAbbrev = snap.is_home ? game?.homeTeam?.abbrev : game?.awayTeam?.abbrev;
    keyPlayersByGameTeam.set(`${snap.game_id}-${snap.is_home}`, pregameKeyPlayers(skaters, new Map(), teamAbbrev ?? '', 8));
    const top = [...skaters].sort((a, b) => (b.compositePpm ?? 0) - (a.compositePpm ?? 0))[0];
    if (top) {
      topHeatByGameTeam.set(`${snap.game_id}-${snap.is_home}`, top.compositePpm ?? 0);
    }
  }

  return { games, predictions, odds, topHeatByGameTeam, keyPlayersByGameTeam };
}

// ─── Player ───────────────────────────────────────────────────────────────────

export type GoalieAgg = {
  gp: number; wins: number; losses: number; otl: number;
  shotsAgainst: number; goalsAgainst: number; savePct: number;
  toiSeconds: number; gaa: number;
};

export async function fetchPlayer(id: string) {
  // Fetch player info first — position_code determines which stats table to query
  const { data: player, error: pErr } = await supabaseAdmin
    .from('players')
    .select(`
      *, teams(id, abbrev, name, logo_url),
      birth_date, birth_city, birth_state_province, birth_country,
      height_inches, weight_pounds, shoots_catches,
      draft_year, draft_round, draft_pick, draft_team_abbrev,
      career_games, career_goals, career_assists, career_points, career_plus_minus
    `)
    .eq('id', id)
    .single();

  if (pErr) throw pErr;

  const isGoalie = player?.position_code === 'G';

  // The page needs the latest snapshot in full and, for the season-long trend
  // chart, three columns of the rest — about one row a day (older days keep
  // one snapshot each). It used to read 300 full rows per render.
  // A date (not a timestamp) keeps the query's fallback key stable all day.
  const since = `${currentSeason().slice(0, 4)}-09-01`;
  const [{ data: latestSnap }, { data: history }, { data: rawGameStats }] = await Promise.all([
    supabaseAdmin
      .from('player_metric_snapshots')
      .select('*')
      .eq('player_id', id)
      .order('calculated_at', { ascending: false })
      .limit(1),
    supabaseAdmin
      .from('player_metric_snapshots')
      .select('calculated_at, momentum_ppm, momentum_games')
      .eq('player_id', id)
      .gte('calculated_at', since)
      .order('calculated_at', { ascending: true })
      .limit(500),
    isGoalie
      ? supabaseAdmin
          .from('game_goalie_stats')
          .select('game_id, save_pct, goals_against, shots_against, toi_seconds, decision')
          .eq('player_id', id)
          .order('game_id', { ascending: false })
          .limit(82) // full regular season + playoffs
      : supabaseAdmin
          .from('game_player_stats')
          .select('*')
          .eq('player_id', id)
          .order('game_id', { ascending: false })
          .limit(100),
  ]);

  // Oldest first, ending with the full latest snapshot.
  const latest = latestSnap?.[0];
  const metricTimeline = [
    ...(history ?? []).filter(h => h.calculated_at !== latest?.calculated_at),
    ...(latest ? [latest] : []),
  ];

  // Enrich game stats with game metadata, and fetch team recent games for scratch detection.
  // These are independent — teamId is known from the player record, game IDs from rawGameStats.
  let recentGames = rawGameStats ?? [];
  const teamId = player?.team_id ?? (player as { teams?: { id?: number } })?.teams?.id ?? null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [gameRows, tgRows]: [any[], any[]] = await Promise.all([
    recentGames.length > 0
      ? (async () => {
          const { data } = await supabaseAdmin
            .from('games')
            .select(`
              id, game_date, home_score, away_score, home_team_id, away_team_id,
              home_team:teams!games_home_team_id_fkey(abbrev),
              away_team:teams!games_away_team_id_fkey(abbrev)
            `)
            .in('id', recentGames.map((g: { game_id: number }) => g.game_id));
          return data ?? [];
        })()
      : Promise.resolve([]),
    teamId
      ? (async () => {
          const { data } = await supabaseAdmin
            .from('games')
            .select('id, game_date')
            .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
            .in('game_state', ['FINAL', 'OFF'])
            .order('game_date', { ascending: false })
            .limit(15);
          return data ?? [];
        })()
      : Promise.resolve([]),
  ]);

  const gameMap = new Map(gameRows.map((g: { id: number }) => [g.id, g]));
  recentGames = recentGames.map((g: { game_id: number }) => ({ ...g, games: gameMap.get(g.game_id) ?? null }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const teamRecentGames: any[] = tgRows.length > 0 ? tgRows : gameRows;

  const playerGameIds = new Set(recentGames.map((g: { game_id: number }) => g.game_id));
  const lastPlayedDate: string | null = recentGames.length > 0
    ? (recentGames[0]?.games?.game_date ?? null)
    : null;

  // Count consecutive games missed from the most recent team game backward
  const teamGamesSorted = [...teamRecentGames].sort(
    (a: { game_date: string }, b: { game_date: string }) => b.game_date.localeCompare(a.game_date)
  );
  let consecutiveGamesMissed = 0;
  for (const g of teamGamesSorted) {
    if (playerGameIds.has(g.id)) break;
    consecutiveGamesMissed++;
  }

  // Goalie season + recent aggregates (computed from all fetched game_goalie_stats rows)
  let goalieStats: { season: GoalieAgg; recent: GoalieAgg } | null = null;
  if (isGoalie && rawGameStats && rawGameStats.length > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const agg = (rows: any[]): GoalieAgg => {
      const gp = rows.length;
      const wins = rows.filter(r => r.decision === 'W' || r.decision === 'SOW').length;
      const losses = rows.filter(r => r.decision === 'L').length;
      const otl = rows.filter(r => r.decision === 'O' || r.decision === 'OT' || r.decision === 'SOL').length;
      const shotsAgainst = rows.reduce((s: number, r: { shots_against?: number }) => s + (r.shots_against ?? 0), 0);
      const goalsAgainst = rows.reduce((s: number, r: { goals_against?: number }) => s + (r.goals_against ?? 0), 0);
      const savePct = gp > 0 ? rows.reduce((s: number, r: { save_pct?: number }) => s + (r.save_pct ?? 0), 0) / gp : 0;
      const toiSeconds = rows.reduce((s: number, r: { toi_seconds?: number }) => s + (r.toi_seconds ?? 0), 0);
      const gaa = toiSeconds > 0 ? goalsAgainst / (toiSeconds / 3600) : 0;
      return { gp, wins, losses, otl, shotsAgainst, goalsAgainst, savePct, toiSeconds, gaa };
    };
    // "Season" = this season only — the fetch spans up to 82 games across seasons.
    const startYear = Number(currentSeason().slice(0, 4));
    goalieStats = {
      season: agg(currentSeasonRows(rawGameStats, startYear)),
      recent: agg(rawGameStats.slice(0, 5)),
    };
  }

  return { player, metricTimeline, recentGames, consecutiveGamesMissed, lastPlayedDate, goalieStats };
}

// ─── Playoff utilities ────────────────────────────────────────────────────────

export function isPlayoffGameId(id: number): boolean {
  return Math.floor(id / 10000) % 100 === 3;
}

export function parsePlayoffGameId(id: number): { round: number; series: number; gameInSeries: number } {
  const suffix = id % 10000;
  return { round: Math.floor(suffix / 100), series: Math.floor((suffix % 100) / 10), gameInSeries: suffix % 10 };
}

export interface SeriesInfo {
  round: number;
  seriesNum: number;
  awayTeam: { id: number; abbrev: string; name: string };
  homeTeam: { id: number; abbrev: string; name: string };
  awayWins: number;
  homeWins: number;
  totalPlayed: number;
  isComplete: boolean;
  nextGame: { id: number; game_date: string; start_time_utc: string | null } | null;
  seriesGames: Array<{ gameNum: number; seriesAwayScore: number; seriesHomeScore: number }>;
}

export async function fetchPlayoffActiveTeams(): Promise<Set<number>> {
  const now = Date.now();
  if (_playoffTeamsCache && now - _playoffTeamsCache.ts < 5 * 60_000) {
    return _playoffTeamsCache.teams;
  }
  const { data } = await supabaseAdmin
    .from('games').select('id, home_team_id, away_team_id').eq('game_state', 'FUT')
    // Unplayed "if necessary" playoff games stay FUT forever — only future dates count.
    .gte('game_date', new Date().toISOString().slice(0, 10))
    .limit(300);
  const active = new Set<number>();
  for (const g of data ?? []) {
    if (isPlayoffGameId(g.id)) { active.add(g.home_team_id); active.add(g.away_team_id); }
  }
  _playoffTeamsCache = { teams: active, ts: now };
  return active;
}

let _seasonPhaseCache: { data: { regularSeasonStartDate: string | null; daysUntilStart: number | null; isPreseason: boolean }; ts: number } | null = null;

// How many days until the NHL regular season starts (negative once it's underway).
// Used to show a preseason countdown banner instead of the standard "new here" copy.
export async function fetchSeasonPhase() {
  const now = Date.now();
  if (_seasonPhaseCache && now - _seasonPhaseCache.ts < 6 * 60 * 60_000) {
    return _seasonPhaseCache.data;
  }
  const today = new Date().toISOString().slice(0, 10);
  let regularSeasonStartDate: string | null = null;
  try {
    const info = await getSeasonDates(today);
    regularSeasonStartDate = info.regularSeasonStartDate ?? null;
  } catch {
    regularSeasonStartDate = null;
  }

  let daysUntilStart: number | null = null;
  let isPreseason = false;
  if (regularSeasonStartDate) {
    const msPerDay = 24 * 60 * 60 * 1000;
    daysUntilStart = Math.ceil(
      (new Date(`${regularSeasonStartDate}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / msPerDay
    );
    isPreseason = daysUntilStart > 0;
  }

  const result = { regularSeasonStartDate, daysUntilStart, isPreseason };
  _seasonPhaseCache = { data: result, ts: now };
  return result;
}

// seasonYear defaults to the current in-progress season (for the playoffs page's
// "live bracket" view) but can be overridden — e.g. by the game detail page,
// which needs the series for whatever season that specific game belongs to,
// not necessarily the current one.
export async function fetchSeriesStandings(seasonYear?: number): Promise<Map<string, SeriesInfo>> {
  if (seasonYear === undefined) {
    const now = new Date();
    seasonYear = now.getMonth() < 8 ? now.getFullYear() - 1 : now.getFullYear();
  }
  const idMin = seasonYear * 1000000 + 30000;
  const idMax = seasonYear * 1000000 + 39999;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await supabaseAdmin
    .from('games')
    .select(`id, home_score, away_score, game_state, game_date, start_time_utc,
      home_team:teams!games_home_team_id_fkey(id, abbrev, name),
      away_team:teams!games_away_team_id_fkey(id, abbrev, name)`)
    .gte('id', idMin).lte('id', idMax).order('id');

  const map = new Map<string, SeriesInfo>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const g of (data ?? []) as any[]) {
    const { round, series } = parsePlayoffGameId(g.id);
    const key = `${round}-${series}`;
    if (!map.has(key)) {
      map.set(key, { round, seriesNum: series, awayTeam: g.away_team, homeTeam: g.home_team,
        awayWins: 0, homeWins: 0, totalPlayed: 0, isComplete: false, nextGame: null, seriesGames: [] });
    }
    const s = map.get(key)!;
    if (g.game_state === 'FINAL' || g.game_state === 'OFF') {
      s.totalPlayed++;
      // Home/away designation rotates across games in a series — match by team ID
      // to correctly attribute wins to the series-designated home/away team.
      const homeWon = (g.home_score ?? 0) > (g.away_score ?? 0);
      if (g.home_team?.id === s.homeTeam.id) {
        if (homeWon) s.homeWins++; else s.awayWins++;
      } else {
        if (homeWon) s.awayWins++; else s.homeWins++;
      }
      if (s.awayWins === 4 || s.homeWins === 4) s.isComplete = true;
      const { gameInSeries } = parsePlayoffGameId(g.id);
      const gameHomeIsSeriesHome = g.home_team?.id === s.homeTeam.id;
      s.seriesGames.push({
        gameNum: gameInSeries,
        seriesAwayScore: gameHomeIsSeriesHome ? (g.away_score ?? 0) : (g.home_score ?? 0),
        seriesHomeScore: gameHomeIsSeriesHome ? (g.home_score ?? 0) : (g.away_score ?? 0),
      });
    } else if (g.game_state === 'FUT' && !s.nextGame) {
      s.nextGame = { id: g.id, game_date: g.game_date, start_time_utc: g.start_time_utc ?? null };
    }
  }
  for (const s of map.values()) {
    s.seriesGames.sort((a, b) => a.gameNum - b.gameNum);
  }
  return map;
}

// ─── Daily Recap Data ─────────────────────────────────────────────────────────

export async function fetchRecapData(date: string) {
  const modelVersion = await latestModelVersion();

  // Step 1: games for the date
  const { data: games } = await supabaseAdmin
    .from('games')
    .select(`
      id, game_date, home_score, away_score, youtube_highlight_id,
      venue, start_time_utc, three_stars, team_game_stats,
      home_team:teams!games_home_team_id_fkey(id, abbrev, name, logo_url),
      away_team:teams!games_away_team_id_fkey(id, abbrev, name, logo_url)
    `)
    .eq('game_date', date)
    .in('game_state', ['FINAL', 'OFF']);

  if (!games?.length) return null;

  const gameIds = games.map((g: { id: number }) => g.id);

  // Step 2: all game-ID-dependent queries in parallel.
  // Predictions now filtered to this date's games only (was fetching the full season).
  const [
    { data: predictions },
    { data: stats },
    { data: goalieStats },
  ] = await Promise.all([
    supabaseAdmin
      .from('predictions')
      .select('game_id, home_win_probability, predicted_home_score, predicted_away_score, prediction_outcomes(correct_winner, actual_home_score, actual_away_score)')
      .eq('model_version', modelVersion)
      .in('game_id', gameIds),
    supabaseAdmin
      .from('game_player_stats')
      .select(`
        player_id, game_id, goals, assists, plus_minus, toi_seconds, shots_on_goal,
        players(first_name, last_name, position_code, headshot_url),
        teams(id, abbrev, name)
      `)
      .in('game_id', gameIds)
      .neq('players.position_code', 'G'),
    supabaseAdmin
      .from('game_goalie_stats')
      .select(`player_id, game_id, goals_against, saves: shots_against, toi_seconds, decision, players(first_name, last_name), teams(abbrev)`)
      .in('game_id', gameIds)
      .eq('goals_against', 0)
      .gt('toi_seconds', 3000), // at least 50 min — full game
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const predMap = new Map<number, any>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const p of (predictions ?? []) as any[]) {
    predMap.set(p.game_id, p);
  }

  // Top skater performers
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const topPerformers = (stats as any[] ?? [])
    .filter(s => s.players)
    .sort((a, b) => (b.goals + b.assists) - (a.goals + a.assists))
    .slice(0, 8);

  // Step 3: momentum snapshots for top performers
  const topIds = topPerformers.map((p: { player_id: number }) => p.player_id);
  const { data: snapshots } = topIds.length ? await supabaseAdmin
    .from('player_metric_snapshots')
    .select('player_id, momentum_ppm, season_ppm, momentum_rank')
    .in('player_id', topIds)
    .order('calculated_at', { ascending: false })
    .limit(topIds.length * 2) : { data: [] };

  const snapMap = new Map<number, { momentum_ppm: number; season_ppm: number; momentum_rank: number }>();
  for (const s of snapshots ?? []) {
    if (!snapMap.has(s.player_id)) snapMap.set(s.player_id, s);
  }

  // Step 4: series context — only for playoff games
  const seriesMap = new Map<number, string>(); // game_id → "Game N · X leads Y–Z" or "Game N · Tied Y–Y"
  if (games?.length && isPlayoffGameId((games as any[])[0]?.id)) {
    const allSeries = await fetchSeriesStandings();
    for (const g of (games as any[])) {
      const { round, series, gameInSeries } = parsePlayoffGameId(g.id);
      const s = allSeries.get(`${round}-${series}`);
      if (!s) continue;
      const awayW = s.awayWins - ((g.game_state === 'FINAL' || g.game_state === 'OFF') && (g.away_score ?? 0) > (g.home_score ?? 0) ? 1 : 0);
      const homeW = s.homeWins - ((g.game_state === 'FINAL' || g.game_state === 'OFF') && (g.home_score ?? 0) > (g.away_score ?? 0) ? 1 : 0);
      const label = awayW === homeW
        ? `Tied ${awayW}–${homeW}`
        : awayW > homeW
        ? `${s.awayTeam?.abbrev} leads ${awayW}–${homeW}`
        : `${s.homeTeam?.abbrev} leads ${homeW}–${awayW}`;
      seriesMap.set(g.id, `Game ${gameInSeries} · ${label}`);
    }
  }

  return {
    games,
    predMap,
    seriesMap,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    topPerformers: topPerformers.map((p: any) => ({
      ...p,
      snapshot: snapMap.get(p.player_id) ?? null,
    })),
    shutouts: goalieStats ?? [],
    // Each game's skaters with a point, best first (game stories).
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    gamePerformers: ((stats ?? []) as any[]).filter(r => r.players && (r.goals ?? 0) + (r.assists ?? 0) > 0)
      .sort((a, b) => (b.goals + b.assists) - (a.goals + a.assists) || b.goals - a.goals)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .reduce((m, r) => m.set(r.game_id, [...(m.get(r.game_id) ?? []), r]), new Map<number, any[]>()),
  };
}

export async function fetchRecentSoftSignals(withinHours = 48, limit = 15) {
  const since = new Date(Date.now() - withinHours * 3_600_000).toISOString();
  const { data } = await supabaseAdmin
    .from('soft_signals')
    .select('type, title, content, source, published_at')
    .gte('fetched_at', since)
    .order('published_at', { ascending: false })
    .limit(limit);
  return data ?? [];
}

// What a finished game's cover needs: teams, score, three stars, and whether
// our pick missed (the "upset" tag). Null until the game is final.
export async function fetchGameCover(gameId: number) {
  const [{ data: g }, version] = await Promise.all([
    supabaseAdmin.from('games')
      .select('id, game_date, game_state, home_score, away_score, three_stars, home_team:teams!games_home_team_id_fkey(abbrev), away_team:teams!games_away_team_id_fkey(abbrev)')
      .eq('id', gameId).maybeSingle(),
    latestModelVersion(),
  ]);
  if (!g || !['FINAL', 'OFF'].includes(g.game_state ?? '')) return null;
  const { data: pred } = await supabaseAdmin.from('predictions')
    .select('prediction_outcomes(correct_winner)').eq('game_id', gameId).eq('model_version', version).maybeSingle();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const outcome = (pred?.prediction_outcomes as any)?.[0]?.correct_winner ?? (pred?.prediction_outcomes as any)?.correct_winner;
  return { game: g, pickMissed: outcome === false };
}

// The AI game story for one finished game (migration 017), or null — also null
// while the table doesn't exist yet, so game pages never depend on it.
export async function fetchGameStory(gameId: number): Promise<{ headline: string; dek: string; body: string; game_date: string } | null> {
  const { data, error } = await supabaseAdmin
    .from('game_stories').select('headline, dek, body, game_date').eq('game_id', gameId).maybeSingle();
  return error ? null : data;
}

// A night's game stories (headline and dek), by game id — empty until migration 017.
export async function fetchGameStoriesByDate(date: string): Promise<Map<number, { headline: string; dek: string }>> {
  const { data, error } = await supabaseAdmin.from('game_stories').select('game_id, headline, dek').eq('game_date', date);
  return new Map(error ? [] : (data ?? []).map(r => [r.game_id as number, { headline: r.headline as string, dek: r.dek as string }]));
}

export async function fetchRecentRecaps(limit = 30) {
  const { data } = await supabaseAdmin
    .from('daily_recaps')
    .select('date, title, summary, games_count, generated_at, hero_image_url')
    .order('date', { ascending: false })
    .limit(limit);
  return data ?? [];
}

export async function fetchRecap(date: string) {
  const { data } = await supabaseAdmin
    .from('daily_recaps')
    .select('*')
    .eq('date', date)
    .single();
  return data ?? null;
}

// ─── Accuracy ─────────────────────────────────────────────────────────────────

// Active model's winner accuracy for the current regular season (homepage strip).
// Small, bounded query, cached 30 min per instance — fetchAccuracy() is far heavier.
// [first, end) game ids of the current regular season (Y02NNNN; playoffs are Y03NNNN).
export function regularSeasonGameIdRange(now: Date): [number, number] {
  const y = now.getUTCMonth() + 1 >= 9 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  return [y * 1_000_000 + 20_000, y * 1_000_000 + 30_000];
}

let _pickAccCache: { value: number | null; ts: number } | null = null;
export async function fetchSeasonPickAccuracy(): Promise<number | null> {
  if (_pickAccCache && Date.now() - _pickAccCache.ts < 30 * 60_000) return _pickAccCache.value;
  const model = await latestModelVersion();
  const [lo, hi] = regularSeasonGameIdRange(new Date());
  // Count-only queries: no rows transferred, so PostgREST's 1,000-row cap can't truncate.
  const base = () => supabaseAdmin
    .from('prediction_outcomes')
    .select('correct_winner, predictions!inner(model_version, game_id)', { count: 'exact', head: true })
    .eq('predictions.model_version', model)
    .gte('predictions.game_id', lo)
    .lt('predictions.game_id', hi);
  const [all, hit] = await Promise.all([base().not('correct_winner', 'is', null), base().eq('correct_winner', true)]);
  if (all.error) throw all.error;
  if (hit.error) throw hit.error;
  const value = all.count ? ((hit.count ?? 0) / all.count) * 100 : null;
  _pickAccCache = { value, ts: Date.now() };
  return value;
}

// Search index: every active player + team, with latest Heat. Paged under the
// 1,000-row PostgREST cap. Served via the CDN-cached /api/search-index.
export async function fetchSearchIndex() {
  const page = async <T,>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) => {
    const out: T[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await build(from, from + 999);
      if (error) throw error;
      out.push(...(data ?? []));
      if ((data ?? []).length < 1000) return out;
    }
  };
  const since = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const [players, snaps, { data: teams, error: tErr }] = await Promise.all([
    page(async (f, t) => supabaseAdmin.from('players')
      .select('id, first_name, last_name, position_code, headshot_url, teams(abbrev)')
      .eq('is_active', true).order('id').range(f, t)),
    page(async (f, t) => supabaseAdmin.from('player_metric_snapshots')
      .select('player_id, momentum_ppm, calculated_at')
      .gte('calculated_at', since).order('calculated_at', { ascending: false }).range(f, t)),
    supabaseAdmin.from('teams').select('id, name, abbrev').order('name'),
  ]);
  if (tErr) throw tErr;
  // Newest snapshot per player wins (rows are newest-first).
  const latest = new Map<number, { player_id: number; momentum_ppm: number | null }>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const s of snaps as any[]) if (!latest.has(s.player_id)) latest.set(s.player_id, s);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  // Only teams with active players (drops relocated/defunct franchises).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const live = new Set((players as any[]).map(p => p.teams?.abbrev).filter(Boolean));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return buildSearchIndex(players as any[], [...latest.values()], (teams ?? []).filter(t => live.has(t.abbrev)));
}

// Pre-game key players (top Heat, three per team) for games already in the DB,
// e.g. finished games on the homepage — from the stored pre-game snapshots.
export async function fetchPregameKeyPlayers(games: { id: number; home: string; away: string }[]): Promise<Map<string, KeyPlayer[]>> {
  const out = new Map<string, KeyPlayer[]>();
  if (!games.length) return out;
  const { data } = await supabaseAdmin
    .from('game_team_snapshots')
    .select('game_id, is_home, skater_snapshots')
    .in('game_id', games.map(g => g.id));
  for (const snap of data ?? []) {
    const g = games.find(x => x.id === snap.game_id);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    out.set(`${snap.game_id}-${snap.is_home}`, pregameKeyPlayers((snap.skater_snapshots as any[]) ?? [], new Map(), (snap.is_home ? g?.home : g?.away) ?? '', 8));
  }
  return out;
}

// Goals/assists per player for finished games: gameId → playerId → line.
export async function fetchStatLines(gameIds: number[]): Promise<Map<number, Map<number, { goals: number; assists: number }>>> {
  const out = new Map<number, Map<number, { goals: number; assists: number }>>();
  if (!gameIds.length) return out;
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin
      .from('game_player_stats')
      .select('game_id, player_id, goals, assists')
      .in('game_id', gameIds).order('id').range(from, from + 999);
    if (error) throw error;
    for (const r of data ?? []) {
      if (!out.has(r.game_id)) out.set(r.game_id, new Map());
      out.get(r.game_id)!.set(r.player_id, { goals: r.goals ?? 0, assists: r.assists ?? 0 });
    }
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

// Everything a game's share image needs, in a few small queries (not fetchMatch,
// which is dozens of queries + NHL calls — share images are hit by social crawlers).
export async function fetchGameShareCard(id: number): Promise<GameCardData | null> {
  const [{ data: g }, model] = await Promise.all([
    supabaseAdmin.from('games')
      .select('id, game_date, game_state, start_time_utc, home_score, away_score, home_team:teams!games_home_team_id_fkey(abbrev, name), away_team:teams!games_away_team_id_fkey(abbrev, name)')
      .eq('id', id).maybeSingle(),
    latestModelVersion(),
  ]);
  if (!g) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const home = (g.home_team as any)?.abbrev ?? '?', away = (g.away_team as any)?.abbrev ?? '?';
  const final = ['FINAL', 'OFF'].includes(g.game_state ?? '');
  const [{ data: pred }, keys, stats, rankings] = await Promise.all([
    supabaseAdmin.from('predictions').select('home_win_probability, prediction_outcomes(correct_winner)')
      .eq('game_id', id).eq('model_version', model).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    fetchPregameKeyPlayers([{ id, home, away }]),
    final ? fetchStatLines([id]) : Promise.resolve(new Map<number, Map<number, { goals: number; assists: number }>>()),
    fetchRankings().catch(() => null),
  ]);
  const ids = [...(keys.get(`${id}-false`) ?? []), ...(keys.get(`${id}-true`) ?? [])].map(k => k.playerId);
  const photos = ids.length ? await fetchPlayerPhotos(ids) : new Map<number, string>();
  const st = stats.get(id)?.size ? stats.get(id)! : null;
  const homePct = pred?.home_win_probability == null ? null : Math.round(pred.home_win_probability * 100);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const outcome = (pred?.prediction_outcomes as any)?.[0]?.correct_winner;
  return {
    id, href: '', state: g.game_state ?? 'FUT', startTimeUTC: g.start_time_utc ?? null,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    away: { abbrev: away, name: (g.away_team as any)?.name ?? away, score: g.away_score, pct: homePct == null ? null : 100 - homePct, players: cardPlayers(keys.get(`${id}-false`), photos, st, rankings?.heatByPlayer, { attack: rankings?.heatRankByPlayer }) },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    home: { abbrev: home, name: (g.home_team as any)?.name ?? home, score: g.home_score, pct: homePct, players: cardPlayers(keys.get(`${id}-true`), photos, st, rankings?.heatByPlayer, { attack: rankings?.heatRankByPlayer }) },
    pick: homePct == null ? null : homePct >= 50 ? { abbrev: home, pct: homePct } : { abbrev: away, pct: 100 - homePct },
    pickResult: !final || outcome == null ? null : outcome ? 'hit' : 'miss',
  };
}

// Recent form + photo for a game's key players (a handful of ids).
export async function fetchKeyPlayerForm(playerIds: number[]): Promise<Map<number, { goals: number; assists: number; games: number; photo: string | null }>> {
  const out = new Map<number, { goals: number; assists: number; games: number; photo: string | null }>();
  if (!playerIds.length) return out;
  const { data } = await supabaseAdmin
    .from('player_metric_snapshots')
    .select('player_id, momentum_goals, momentum_assists, momentum_games, calculated_at, players(headshot_url)')
    .in('player_id', playerIds)
    .order('calculated_at', { ascending: false })
    .limit(playerIds.length * 4);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const r of (data ?? []) as any[]) {
    if (out.has(r.player_id)) continue;
    out.set(r.player_id, { goals: r.momentum_goals ?? 0, assists: r.momentum_assists ?? 0, games: r.momentum_games ?? 0, photo: r.players?.headshot_url ?? null });
  }
  return out;
}

// Headshot URLs for a handful of players (e.g. homepage "watch for").
export async function fetchPlayerPhotos(playerIds: number[]): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  if (!playerIds.length) return out;
  const { data } = await supabaseAdmin.from('players').select('id, headshot_url').in('id', playerIds);
  for (const r of data ?? []) if (r.headshot_url) out.set(r.id, r.headshot_url);
  return out;
}

// Fetch every row of a query in 1,000-row pages — PostgREST silently caps a
// single response at 1,000 rows regardless of .limit(). Throws on error rather
// than returning partial data.
export async function pageAll<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await fetchPage(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) return out;
  }
}

// Every player's latest snapshot row (one per player, from the last 8 days).
// A plain "newest first" .limit(N) only reaches the players of the last few
// ingest batches — 606 of 817 on 2026-10-22, so 211 players (both Tkachuks
// among them) were missing from every ranking. The window must outlast a team's
// longest normal gap between games: the metrics run only writes players whose
// numbers changed, so with a 30 h window 510 of 877 players (the whole Ducks
// line leading the Heat board) dropped out on 2026-11-11.
//
// Two steps, because 8 days is ~4,000 rows: reading them whole with the joins
// was ~4 MB per build and helped take the memory-bound database down the same
// day. Step 1 reads only ids (narrow), step 2 the full rows of each player's
// newest one. `filter` adds joins' conditions to step 2.
const LATEST_WINDOW_MS = 8 * 86_400_000;
const ID_CHUNK = 150;
export async function latestSnapshotRows<T>(
  select: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  filter: (q: any) => any = q => q,
): Promise<T[]> {
  const { data: newest, error } = await supabaseAdmin
    .from('player_metric_snapshots').select('calculated_at')
    .order('calculated_at', { ascending: false }).limit(1);
  if (error) throw error;
  if (!newest?.length) return [];
  const since = new Date(new Date(newest[0].calculated_at).getTime() - LATEST_WINDOW_MS).toISOString();
  const keys = await pageAll<{ id: string; player_id: number }>((from, to) => supabaseAdmin
    .from('player_metric_snapshots').select('id, player_id')
    .gte('calculated_at', since)
    .order('calculated_at', { ascending: false })
    .order('player_id')
    .range(from, to));
  const seen = new Set<number>();
  const ids = keys.filter(k => !seen.has(k.player_id) && !!seen.add(k.player_id)).map(k => k.id);
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const { data, error: e } = await filter(supabaseAdmin.from('player_metric_snapshots').select(select))
      .in('id', ids.slice(i, i + ID_CHUNK));
    if (e) throw e;
    out.push(...(data ?? []));
  }
  return out;
}

type OutcomeRow = { correct_winner: boolean | null; home_score_error: number | null; away_score_error: number | null; predictions: unknown };
export function aggregateOutcomes(rows: OutcomeRow[]) {
  const out = new Map<string, { withOutcome: number; correctWinner: number; totalHomeErr: number; totalAwayErr: number }>();
  for (const row of rows) {
    const version = (row.predictions as { model_version?: string } | null)?.model_version;
    if (!version) continue;
    const o = out.get(version) ?? { withOutcome: 0, correctWinner: 0, totalHomeErr: 0, totalAwayErr: 0 };
    o.withOutcome++;
    if (row.correct_winner) o.correctWinner++;
    o.totalHomeErr += row.home_score_error ?? 0;
    o.totalAwayErr += row.away_score_error ?? 0;
    out.set(version, o);
  }
  return out;
}

export async function fetchAccuracy() {
  const VERSIONS = ['v1.0', 'v1.1', 'v1.2', 'v1.3', 'v1.4', 'v1.5', 'v1.6', 'v1.7', 'v1.8', 'v1.9'];

  // Three independent queries running in parallel:
  // 1. Model version metadata
  // 2. Total prediction counts per version (count-only — no row transfer, no limit issues)
  // 3. All outcome records joined to model_version (paged — several thousand rows)
  // 4. Recent predictions for the per-game comparison table (most recent 100 games × 8 versions)
  const [
    { data: modelVersionsMeta, error: mvErr },
    predCounts,
    outcomeRows,
    { data: recentPredRows },
  ] = await Promise.all([
    supabaseAdmin
      .from('model_versions')
      .select('version, description, created_at, is_active'),

    // Count total predictions per version without fetching rows
    Promise.all(
      VERSIONS.map(v =>
        supabaseAdmin
          .from('predictions')
          .select('*', { count: 'exact', head: true })
          .eq('model_version', v)
          .then(({ count }) => ({ version: v, total: count ?? 0 }))
      )
    ),

    // ALL outcome records with their model_version, paged (a single request
    // would be silently cut at 1,000 rows and skew every version's accuracy).
    pageAll<OutcomeRow>((from, to) => supabaseAdmin
      .from('prediction_outcomes')
      .select('correct_winner, home_score_error, away_score_error, predictions!inner ( model_version )')
      .order('id').range(from, to)),

    // Recent predictions for the comparison table — most recent 100 games only
    supabaseAdmin
      .from('predictions')
      .select(`
        id, game_id, model_version, predicted_home_score, predicted_away_score,
        home_win_probability, away_win_probability, created_at,
        prediction_outcomes (
          actual_home_score, actual_away_score,
          home_score_error, away_score_error, correct_winner
        ),
        games (
          game_date,
          home_team:teams!games_home_team_id_fkey ( abbrev ),
          away_team:teams!games_away_team_id_fkey ( abbrev )
        )
      `)
      .in('model_version', VERSIONS)
      .order('created_at', { ascending: false })
      .limit(900), // 100 games × 9 versions
  ]);

  if (mvErr) throw mvErr;

  const outcomeStats = aggregateOutcomes(outcomeRows);

  const modelStats = predCounts.map(({ version, total }) => {
    const o = outcomeStats.get(version) ?? { withOutcome: 0, correctWinner: 0, totalHomeErr: 0, totalAwayErr: 0 };
    return {
      version,
      totalPredictions: total,
      withOutcome: o.withOutcome,
      winnerAccuracyPct: o.withOutcome > 0
        ? Math.round((o.correctWinner / o.withOutcome) * 1000) / 10
        : null,
      avgHomeError: o.withOutcome > 0
        ? Math.round((o.totalHomeErr / o.withOutcome) * 100) / 100
        : null,
      avgAwayError: o.withOutcome > 0
        ? Math.round((o.totalAwayErr / o.withOutcome) * 100) / 100
        : null,
    };
  });

  return { modelVersions: modelVersionsMeta, predictions: recentPredRows ?? [], modelStats };
}

// ─── Team ─────────────────────────────────────────────────────────────────────

export async function fetchTeam(id: string) {
  const { data: team, error } = await supabaseAdmin
    .from('teams')
    .select('*')
    .eq('id', id)
    .single();

  if (error) throw error;

  // Roster, games, and external API calls are all independent — run in parallel
  const [
    { data: players },
    { data: recentGames },
    { data: upcoming },
    seasonStatsResult,
    standingResult,
  ] = await Promise.all([
    supabaseAdmin
      .from('player_metric_snapshots')
      .select(`
        player_id, momentum_rank, composite_ppm, momentum_ppm, season_ppm, breakout_delta,
        energy_bar, momentum_goals, momentum_assists, momentum_points,
        players!inner ( id, first_name, last_name, position_code, headshot_url, injury_status, in_minors, team_id )
      `)
      .eq('players.team_id', team.id)
      .order('calculated_at', { ascending: false })
      .limit(500),
    supabaseAdmin
      .from('games')
      .select(`
        id, game_date, home_score, away_score, game_state,
        home_team:teams!games_home_team_id_fkey ( id, abbrev ),
        away_team:teams!games_away_team_id_fkey ( id, abbrev )
      `)
      .or(`home_team_id.eq.${team.id},away_team_id.eq.${team.id}`)
      .in('game_state', ['FINAL', 'OFF'])
      .order('game_date', { ascending: false })
      .limit(10),
    supabaseAdmin
      .from('games')
      .select(`
        id, game_date, start_time_utc, game_state,
        home_team:teams!games_home_team_id_fkey ( id, abbrev ),
        away_team:teams!games_away_team_id_fkey ( id, abbrev )
      `)
      .or(`home_team_id.eq.${team.id},away_team_id.eq.${team.id}`)
      .in('game_state', ['FUT', 'PRE', 'LIVE', 'CRIT'])
      // Unplayed "if necessary" playoff games stay FUT forever — upcoming means today or later (ET).
      .gte('game_date', new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }))
      .order('game_date', { ascending: true })
      .limit(5),
    getTeamSeasonStats(team.abbrev).catch(() => null),
    getStandings(new Date().toISOString().slice(0, 10))
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((s: any) => (s.standings as any[])?.find((st: any) => st.teamAbbrev?.default === team.abbrev) ?? null)
      .catch(() => null),
  ]);

  // Deduplicate roster — latest snapshot per player
  const seen = new Set<number>();
  const roster = (players ?? []).filter(p => {
    if (seen.has(p.player_id)) return false;
    seen.add(p.player_id);
    return true;
  }).sort((a, b) => (b.composite_ppm ?? 0) - (a.composite_ppm ?? 0));

  // Compute consecutive games missed per player using team's recent game list
  const rosterPlayerIds = roster.map(p => p.player_id);
  const teamGameIds = (recentGames ?? []).map((g: { id: number }) => g.id);
  const { data: recentPlayerStats } = teamGameIds.length
    ? await supabaseAdmin
        .from('game_player_stats')
        .select('player_id, game_id')
        .in('player_id', rosterPlayerIds)
        .in('game_id', teamGameIds)
    : { data: [] };

  // Build set of game IDs each player appeared in
  const playerGameSets = new Map<number, Set<number>>();
  for (const row of recentPlayerStats ?? []) {
    if (!playerGameSets.has(row.player_id)) playerGameSets.set(row.player_id, new Set());
    playerGameSets.get(row.player_id)!.add(row.game_id);
  }

  // Team games sorted newest first for consecutive count
  const teamGamesSorted = [...(recentGames ?? [])].sort(
    (a: { game_date: string }, b: { game_date: string }) => b.game_date.localeCompare(a.game_date)
  );

  const rosterWithOutStatus = roster.map(p => {
    const appeared = playerGameSets.get(p.player_id) ?? new Set();
    let consecutive = 0;
    for (const g of teamGamesSorted) {
      if (appeared.has(g.id)) break;
      consecutive++;
    }
    return { ...p, consecutive_games_missed: consecutive };
  });

  return { team, roster: rosterWithOutStatus, recentGames, upcoming, seasonStats: seasonStatsResult, standing: standingResult };
}

// ─── Match ────────────────────────────────────────────────────────────────────

// The game row decides the page state (upcoming / live / final). A failed or
// timed-out query must throw — rendering without it shows a finished game as
// "upcoming" — while "no such row" (PGRST116) is left to the page.
export function assertGameQuery(error: { message?: string; code?: string } | null): void {
  if (error && error.code !== 'PGRST116') throw new Error(`Game query failed: ${error.message || error.code}`);
}

// liveTtl: a game not yet over follows the NHL feed this often (lib/cache-policy.ts).
export async function fetchMatch(id: string, liveTtl?: number | null) {
  // Game record, live NHL data, play-by-play, and model version can all start at once
  const [{ data: game, error: gameError }, liveData, rawPlayByPlay, activeModel] = await Promise.all([
    supabaseAdmin
      .from('games')
      .select(`
        *,
        home_team:teams!games_home_team_id_fkey ( id, abbrev, name ),
        away_team:teams!games_away_team_id_fkey ( id, abbrev, name )
      `)
      .eq('id', id)
      .single(),
    getGameBoxscore(Number(id), liveTtl).catch(() => null),
    getGamePlayByPlay(Number(id), liveTtl).catch(() => null),
    latestModelVersion(),
  ]);

  assertGameQuery(gameError);
  const homeTeamId = game?.home_team_id ?? null;
  const awayTeamId = game?.away_team_id ?? null;
  const gameDate = game?.game_date ?? null;

  // All DB reads are now independent — run in parallel
  const [
    { data: allPredictions },
    { data: snapshots },
    { data: playerStats },
    { data: goalieStats },
    { data: externalOdds },
    { data: headToHeadRaw },
    { data: homeLastGame },
    { data: awayLastGame },
  ] = await Promise.all([
    supabaseAdmin
      .from('predictions')
      .select('*, prediction_outcomes(*)')
      .eq('game_id', id)
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('game_team_snapshots')
      .select('*')
      .eq('game_id', id),
    supabaseAdmin
      .from('game_player_stats')
      .select('*, players(first_name, last_name, position_code, headshot_url)')
      .eq('game_id', id)
      .order('goals', { ascending: false }),
    supabaseAdmin
      .from('game_goalie_stats')
      .select('*, players(first_name, last_name, headshot_url)')
      .eq('game_id', id),
    supabaseAdmin
      .from('external_odds')
      .select('*')
      .eq('game_id', id)
      .order('fetched_at', { ascending: false }),
    // Past meetings between these two teams, regardless of home/away side
    homeTeamId && awayTeamId
      ? supabaseAdmin
          .from('games')
          .select(`id, game_date, home_score, away_score,
            home_team:teams!games_home_team_id_fkey ( abbrev ),
            away_team:teams!games_away_team_id_fkey ( abbrev )`)
          .or(`and(home_team_id.eq.${homeTeamId},away_team_id.eq.${awayTeamId}),and(home_team_id.eq.${awayTeamId},away_team_id.eq.${homeTeamId})`)
          .in('game_state', ['FINAL', 'OFF'])
          .neq('id', id)
          .order('game_date', { ascending: false })
          .limit(6)
      : Promise.resolve({ data: [] }),
    // Most recent prior completed game for each team — used to compute rest days
    homeTeamId && gameDate
      ? supabaseAdmin
          .from('games')
          .select('game_date')
          .or(`home_team_id.eq.${homeTeamId},away_team_id.eq.${homeTeamId}`)
          .in('game_state', ['FINAL', 'OFF'])
          .lt('game_date', gameDate)
          .order('game_date', { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    awayTeamId && gameDate
      ? supabaseAdmin
          .from('games')
          .select('game_date')
          .or(`home_team_id.eq.${awayTeamId},away_team_id.eq.${awayTeamId}`)
          .in('game_state', ['FINAL', 'OFF'])
          .lt('game_date', gameDate)
          .order('game_date', { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  // Sort: active model version first, fall back to most recent if active model has no prediction
  const predictions = (allPredictions ?? []).sort((a, b) => {
    if (a.model_version === activeModel && b.model_version !== activeModel) return -1;
    if (b.model_version === activeModel && a.model_version !== activeModel) return 1;
    return 0;
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const homeSnap = (snapshots ?? []).find((s: any) => s.is_home);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const awaySnap = (snapshots ?? []).find((s: any) => !s.is_home);

  // Real goal-by-goal score progression + recent event feed — no fabricated data.
  // Only meaningful once the game has started, but harmless (empty) otherwise.
  const homeAbbrev = game?.home_team?.abbrev ?? '';
  const awayAbbrev = game?.away_team?.abbrev ?? '';
  const playByPlay = rawPlayByPlay && homeTeamId && awayTeamId
    ? processPlayByPlay(rawPlayByPlay, homeTeamId, awayTeamId, homeAbbrev, awayAbbrev)
    : { momentum: [], recentPlays: [] };

  const dayDiff = (a: string, b: string) => Math.round(
    (new Date(b + 'T00:00:00Z').getTime() - new Date(a + 'T00:00:00Z').getTime()) / 86_400_000
  );
  const restDays = {
    home: homeLastGame?.game_date && gameDate ? dayDiff(homeLastGame.game_date, gameDate) : null,
    away: awayLastGame?.game_date && gameDate ? dayDiff(awayLastGame.game_date, gameDate) : null,
  };

  // Season save% / GAA for the two goalies flagged pre-game by the pipeline's
  // own goalie_snapshot (the same field that already drives the prediction model).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const homeGoalieSnap = (homeSnap?.goalie_snapshot as any) ?? null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const awayGoalieSnap = (awaySnap?.goalie_snapshot as any) ?? null;
  const goalieIds = [homeGoalieSnap?.playerId, awayGoalieSnap?.playerId].filter((v): v is number => !!v);
  const goalieSeasonStats = new Map<number, { savePct: number; gaa: number; gamesPlayed: number }>();
  if (goalieIds.length) {
    const { data: goalieGames } = await supabaseAdmin
      .from('game_goalie_stats')
      .select('player_id, save_pct, goals_against, toi_seconds')
      .in('player_id', goalieIds);
    for (const gId of goalieIds) {
      const rows = (goalieGames ?? []).filter(r => r.player_id === gId);
      if (!rows.length) continue;
      const totalToi = rows.reduce((s, r) => s + (r.toi_seconds ?? 0), 0);
      const totalGA = rows.reduce((s, r) => s + (r.goals_against ?? 0), 0);
      const avgSavePct = rows.reduce((s, r) => s + (r.save_pct ?? 0), 0) / rows.length;
      goalieSeasonStats.set(gId, {
        savePct: avgSavePct,
        gaa: totalToi > 0 ? (totalGA / totalToi) * 3600 : 0,
        gamesPlayed: rows.length,
      });
    }
  }

  return {
    game, liveData, predictions, snapshots, playerStats, goalieStats, externalOdds,
    playByPlay, headToHead: headToHeadRaw ?? [], restDays, goalieSeasonStats,
  };
}

// Season power play / penalty kill % — aggregated from this team's own recent
// completed games (team_game_stats.powerPlay, already ingested as "made/opportunities").
// Bounded to the last 20 games with data so an early-season sample doesn't get treated
// as a full-season rate.
export async function fetchTeamSpecialTeams(teamId: number) {
  const { data } = await supabaseAdmin
    .from('games')
    .select('id, home_team_id, away_team_id, team_game_stats')
    .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
    .in('game_state', ['FINAL', 'OFF'])
    .not('team_game_stats', 'is', null)
    .order('game_date', { ascending: false })
    .limit(20);

  let ppMade = 0, ppOpp = 0, pkGoalsAgainst = 0, pkOpp = 0, gamesConsidered = 0;
  for (const g of data ?? []) {
    const isHome = g.home_team_id === teamId;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const stats = (g.team_game_stats as any[]) ?? [];
    const pp = stats.find(s => s.category === 'powerPlay');
    if (!pp) continue;
    const ownVal = isHome ? pp.homeValue : pp.awayValue;
    const oppVal = isHome ? pp.awayValue : pp.homeValue;
    const [ownMade, ownOpp] = String(ownVal ?? '').split('/').map(Number);
    const [oppMade, oppOpp] = String(oppVal ?? '').split('/').map(Number);
    if (Number.isFinite(ownMade) && Number.isFinite(ownOpp) && ownOpp > 0) { ppMade += ownMade; ppOpp += ownOpp; }
    if (Number.isFinite(oppMade) && Number.isFinite(oppOpp) && oppOpp > 0) { pkGoalsAgainst += oppMade; pkOpp += oppOpp; }
    gamesConsidered++;
  }

  return {
    gamesConsidered,
    powerPlayPct: ppOpp > 0 ? ppMade / ppOpp : null,
    penaltyKillPct: pkOpp > 0 ? (pkOpp - pkGoalsAgainst) / pkOpp : null,
  };
}

// Pre-game vs. most-recent Heat for a set of players — the real basis for a
// "who moved up / who moved down" card. Pre-game value comes from the snapshot
// captured before puck drop (the same input the prediction model used); the
// "moved to" value is each player's latest computed snapshot after the game.
// Each player's Heat PPM from the first metrics run after this game (start
// + 3 h, within two days) — the Heat the game produced. The latest snapshot
// would be today's Heat, unrelated to an older game.
export async function fetchPostGameHeat(playerIds: number[], gameStartUtc: string | null) {
  if (!playerIds.length || !gameStartUtc) return new Map<number, number>();
  const start = Date.parse(gameStartUtc);
  const { data } = await supabaseAdmin
    .from('player_metric_snapshots')
    .select('player_id, momentum_ppm, calculated_at')
    .in('player_id', playerIds)
    .gte('calculated_at', new Date(start + 3 * 3_600_000).toISOString())
    .lt('calculated_at', new Date(start + 48 * 3_600_000).toISOString())
    .order('calculated_at', { ascending: true })
    .limit(playerIds.length * 6);

  const first = new Map<number, number>();
  for (const row of data ?? []) {
    if (!first.has(row.player_id)) first.set(row.player_id, row.momentum_ppm ?? 0);
  }
  return first;
}

// ─── Pipeline Status ──────────────────────────────────────────────────────────
// Returns the most-recent timestamp for each pipeline stage — used on the
// homepage to let you quickly spot stale or broken sync jobs.

// ─── Goalie Rankings ─────────────────────────────────────────────────────────

export async function fetchGoalieRankings() {
  const playoffTeams = await fetchPlayoffActiveTeams();
  const isPlayoffs = playoffTeams.size > 0;

  const { data: goalies } = await supabaseAdmin
    .from('players')
    .select('id, first_name, last_name, headshot_url, birth_country, team_id, teams(id, abbrev, name)')
    .eq('position_code', 'G')
    .eq('is_active', true);

  if (!goalies?.length) return [];

  const filteredGoalies = isPlayoffs
    ? goalies.filter(g => playoffTeams.has(g.team_id ?? 0))
    : goalies;

  const goalieIds = filteredGoalies.map(g => g.id);

  const { data: stats } = await supabaseAdmin
    .from('game_goalie_stats')
    .select('player_id, game_id, save_pct, goals_against, toi_seconds, decision, recorded_at')
    .in('player_id', goalieIds)
    .order('recorded_at', { ascending: false })
    .limit(goalieIds.length * 7);

  const statsByPlayer = new Map<number, typeof stats>();
  for (const s of stats ?? []) {
    const arr = statsByPlayer.get(s.player_id) ?? [];
    if (arr.length < 5) {
      arr.push(s);
      statsByPlayer.set(s.player_id, arr);
    }
  }

  return filteredGoalies
    .map(g => {
      const games = statsByPlayer.get(g.id) ?? [];
      if (games.length < 3) return null;
      const avgSavePct = games.reduce((sum, r) => sum + (r.save_pct ?? 0), 0) / games.length;
      const avgGAA     = games.reduce((sum, r) => sum + (r.goals_against ?? 0), 0) / games.length;
      const decisions  = games.map(r => r.decision as string | null).filter((d): d is string => !!d);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const teams = (g as any).teams as { id: number; abbrev: string; name: string } | null;
      return {
        id: g.id,
        first_name: g.first_name,
        last_name: g.last_name,
        headshot_url: g.headshot_url,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        birth_country: (g as any).birth_country as string | null,
        team_id: g.team_id,
        teams,
        avgSavePct,
        avgGAA,
        decisions,
        gamesPlayed: games.length,
      };
    })
    .filter((g): g is NonNullable<typeof g> => g !== null)
    .sort((a, b) => b.avgSavePct - a.avgSavePct)
    .slice(0, 10);
}

// ─── Series Probability ──────────────────────────────────────────────────────

// ─── Newcomer Watch ───────────────────────────────────────────────────────────

export async function fetchNewcomerWatch() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await latestSnapshotRows<any>(`
      player_id, season_games, momentum_games,
      momentum_goals, momentum_assists,
      season_goals, season_assists,
      momentum_ppm, calculated_at,
      players!inner(
        first_name, last_name, headshot_url, position_code,
        career_games, draft_year, draft_round, draft_pick,
        in_minors, injury_status, birth_country, birth_date,
        teams(id, abbrev)
      )
    `, q => q.gte('season_games', 3));

  // Latest snapshot per player
  const seen = new Set<number>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const latest = (data ?? [] as any[]).filter((r: any) => {
    if (seen.has(r.player_id)) return false;
    seen.add(r.player_id);
    return true;
  });

  const playoffTeams = await fetchPlayoffActiveTeams();
  const isPlayoffs = playoffTeams.size > 0;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const newcomers = latest.filter((r: any) => {
    const p = r.players;
    return p
      && (p.career_games ?? 999) <= 50
      && !p.in_minors
      && !p.injury_status
      && (!isPlayoffs || playoffTeams.has(p.teams?.id));
  });

  // Sort by recent Heat (momentum_ppm) — same metric as the skater rankings
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  newcomers.sort((a: any, b: any) => (b.momentum_ppm ?? 0) - (a.momentum_ppm ?? 0));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return newcomers.slice(0, 15).map((r: any) => ({
    player_id: r.player_id as number,
    season_games:     (r.season_games     ?? 0) as number,
    momentum_games:   (r.momentum_games   ?? 0) as number,
    momentum_goals:   (r.momentum_goals   ?? 0) as number,
    momentum_assists: (r.momentum_assists  ?? 0) as number,
    season_goals:     (r.season_goals     ?? 0) as number,
    season_assists:   (r.season_assists   ?? 0) as number,
    momentum_ppm:     (r.momentum_ppm     ?? 0) as number,
    players: {
      first_name:     r.players.first_name    as string,
      last_name:      r.players.last_name     as string,
      headshot_url:   r.players.headshot_url  as string | null,
      position_code:  r.players.position_code as string,
      career_games:   (r.players.career_games ?? 0) as number,
      draft_year:     r.players.draft_year    as number | null,
      draft_round:    r.players.draft_round   as number | null,
      draft_pick:     r.players.draft_pick    as number | null,
      birth_country:  r.players.birth_country as string | null,
      age:            r.players.birth_date ? Math.floor((Date.now() - Date.parse(r.players.birth_date)) / 31_557_600_000) : null,
      teams:          r.players.teams         as { id: number; abbrev: string } | null,
    },
  }));
}
