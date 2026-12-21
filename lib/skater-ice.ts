// Power-play and shorthanded ice time, hits and blocked shots per skater per game.
//
// The player game log (api-web /player/{id}/game-log), which fills
// game_player_stats, has none of these four: until 2026-12-02 every row stored 0.
// The NHL stats API has them per game in two reports, `timeonice` and `realtime`,
// queried by date range and paged 100 rows at a time.

import { canonicalStatsUrl } from '@/lib/nhl-stats-api';

const BASE = 'https://api.nhle.com/stats/rest/en/skater';
export const PAGE = 100;

export type IceRow = { game_id: number; player_id: number; pp_toi_seconds: number; sh_toi_seconds: number; hits: number; blocked_shots: number };

export function reportUrl(report: 'timeonice' | 'realtime', since: string, until: string, start: number): string {
  const exp = `gameTypeId=2 and gameDate>="${since}" and gameDate<="${until}"`;
  return canonicalStatsUrl(`${BASE}/${report}?isAggregate=false&isGame=true&start=${start}&limit=${PAGE}&cayenneExp=${encodeURIComponent(exp)}`);
}

type Toi = { gameId: number; playerId: number; ppTimeOnIce?: number | null; shTimeOnIce?: number | null };
type Realtime = { gameId: number; playerId: number; hits?: number | null; blockedShots?: number | null };

const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0);

// One row per (game, player) seen in either report; a field missing from its
// report stays 0, as before.
export function mergeIce(toi: Toi[], realtime: Realtime[]): IceRow[] {
  const rows = new Map<string, IceRow>();
  const row = (gameId: number, playerId: number) => {
    const key = `${gameId}:${playerId}`;
    let r = rows.get(key);
    if (!r) { r = { game_id: gameId, player_id: playerId, pp_toi_seconds: 0, sh_toi_seconds: 0, hits: 0, blocked_shots: 0 }; rows.set(key, r); }
    return r;
  };
  for (const t of toi) { const r = row(t.gameId, t.playerId); r.pp_toi_seconds = n(t.ppTimeOnIce); r.sh_toi_seconds = n(t.shTimeOnIce); }
  for (const t of realtime) { const r = row(t.gameId, t.playerId); r.hits = n(t.hits); r.blocked_shots = n(t.blockedShots); }
  return [...rows.values()];
}

// Every page of one report. Throws on an HTTP error so the caller writes nothing
// half-merged (a missing report would zero the other two fields' partner).
async function fetchReport<T>(report: 'timeonice' | 'realtime', since: string, until: string): Promise<T[]> {
  const out: T[] = [];
  for (let start = 0; start < 20_000; start += PAGE) {
    const res = await fetch(reportUrl(report, since, until, start), { signal: AbortSignal.timeout(15_000), cache: 'no-store', headers: { 'User-Agent': 'Mozilla/5.0 (hockeymomentum.com)' } });
    if (!res.ok) throw new Error(`${report} HTTP ${res.status} at ${start}`);
    const body = await res.json() as { data?: T[]; total?: number };
    const page = body.data ?? [];
    out.push(...page);
    if (page.length < PAGE || out.length >= (body.total ?? 0)) break;
  }
  return out;
}

export async function fetchSkaterIce(since: string, until: string): Promise<IceRow[]> {
  const [toi, realtime] = await Promise.all([
    fetchReport<Toi>('timeonice', since, until),
    fetchReport<Realtime>('realtime', since, until),
  ]);
  return mergeIce(toi, realtime);
}
