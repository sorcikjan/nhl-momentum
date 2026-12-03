// Which pages the 08:00 daily run marks stale (docs/superpowers/specs/2026-12-02-render-budget-design.md).
//
// Rules agreed with the user on 2026-12-02:
// - A player's own numbers (Heat, last 5, game log, totals) are current: his
//   page is refreshed after each of his games (post-game worker) and by the
//   08:00 run for every team that played the night before ('daily').
// - Comparisons with others (ranks, percentiles, radar) can lag until his next
//   game, at most 7 days: the Monday 08:00 run refreshes every page ('full').
// - League-wide pages (home, rankings, hot, standings) refresh every run.
// - No player, team or game page is older than 7 days; pipeline-health warns
//   when the last full sweep is older than FULL_SWEEP_MAX_AGE_MS.

export type DailyScope = 'full' | 'daily';

export const FULL_SWEEP_KEY = 'revalidate/last-full';
export const FULL_SWEEP_HISTORY_KEY = 'revalidate/full-history';
// A week plus a day of slack for a late or retried Monday run.
export const FULL_SWEEP_MAX_AGE_MS = 8 * 86_400_000;

// The 08:00 UTC run: the full sweep on Mondays (UTC), otherwise only what changed.
export function dailyScope(now = Date.now()): DailyScope {
  return new Date(now).getUTCDay() === 1 ? 'full' : 'daily';
}

// Null when there's no record yet (first week after deploy): nothing to report.
export function fullSweepOverdue(lastFullIso: string | null | undefined, now = Date.now()): boolean {
  if (!lastFullIso) return false;
  const t = Date.parse(lastFullIso);
  return !Number.isFinite(t) || now - t > FULL_SWEEP_MAX_AGE_MS;
}

// Page paths for /api/revalidate { paths }: absolute, short, at most 500.
export function pathList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((p): p is string => typeof p === 'string' && p.startsWith('/') && p.length < 300))].slice(0, 500);
}
