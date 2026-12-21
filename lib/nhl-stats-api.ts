// Reading whole reports from the NHL stats API (api.nhle.com/stats/rest).
//
// The API answers at most 100 rows per request, whatever `limit` says: since
// about November 2026, limit=-1 returns the first 100 rows plus `total`.
// A season has ~800 skaters, so a report is read page by page with `start`,
// sorted by playerId so the pages don't overlap or skip.

import { externalCache } from '@/lib/cache-policy';

export const STATS_PAGE = 100;

// ─── Canonical requests ──────────────────────────────────────────────────────
// Since about 18 Dec 2026 the API answers only requests in the shape NHL.com
// sends, and "Unsupported request (…)" to anything else (seen 21 Dec 2026):
// - isAggregate, isGame, sort, start and limit must all be present, limit ≤ 100;
// - sort is a JSON list ending with the row id (playerId, or teamId for team
//   reports) as a tiebreak; a single non-id property is refused;
// - cayenneExp clauses are sorted alphabetically, a season is a range
//   (seasonId<=X and seasonId>=X, never seasonId=X), and a date range has both
//   ends with the upper one as "YYYY-MM-DD 23:59:59".
// Report URLs without cayenneExp (/en/team, shiftcharts) pass through unchanged.
export function canonicalStatsUrl(raw: string): string {
  const url = new URL(raw);
  const exp = url.searchParams.get('cayenneExp');
  if (exp == null || !/\/stats\/rest\/[a-z]+\/(skater|goalie|team)\//.test(url.pathname)) return raw;

  const p = url.searchParams;
  const isGame = p.get('isGame') ?? 'false';
  const idKey = /\/team\//.test(url.pathname) ? 'teamId' : 'playerId';

  type Sort = { property: string; direction: string };
  let sort: Sort[] = [];
  const s = p.get('sort');
  if (s) {
    try { const v = JSON.parse(s); sort = Array.isArray(v) ? v : [{ property: String(v), direction: 'ASC' }]; }
    catch { sort = [{ property: s, direction: 'ASC' }]; }
  }
  if (!sort.some(x => x.property === idKey)) sort.push({ property: idKey, direction: 'ASC' });
  // Game-by-game rows (not summed) repeat a player: gameId keeps pages stable.
  // Summed rows have no gameId and the API refuses to sort by it.
  const aggregate = p.get('isAggregate') ?? 'false';
  if (isGame === 'true' && aggregate !== 'true' && idKey === 'playerId' && !sort.some(x => x.property === 'gameId')) sort.push({ property: 'gameId', direction: 'ASC' });

  const clauses: string[] = [];
  let hasUpperDate = false, lowerDate: string | null = null;
  for (const raw of exp.split(/\s+and\s+/i).map(c => c.trim()).filter(Boolean)) {
    const season = raw.match(/^seasonId\s*=\s*(\d{8})$/);
    if (season) { clauses.push(`seasonId<=${season[1]}`, `seasonId>=${season[1]}`); continue; }
    const upper = raw.match(/^gameDate\s*<=\s*"?(\d{4}-\d{2}-\d{2})(?:[ T][\d:]+)?"?$/);
    if (upper) { clauses.push(`gameDate<="${upper[1]} 23:59:59"`); hasUpperDate = true; continue; }
    const lower = raw.match(/^gameDate\s*>=\s*"?(\d{4}-\d{2}-\d{2})(?:[ T][\d:]+)?"?$/);
    if (lower) { clauses.push(`gameDate>="${lower[1]}"`); lowerDate = lower[1]; continue; }
    clauses.push(raw.replace(/\s+/g, ''));
  }
  // An open-ended "since" range: up to the end of today (UTC), which covers
  // every game already played.
  if (lowerDate && !hasUpperDate) clauses.push(`gameDate<="${new Date().toISOString().slice(0, 10)} 23:59:59"`);
  clauses.sort();

  const limit = Math.min(Number(p.get('limit') ?? STATS_PAGE) > 0 ? Number(p.get('limit') ?? STATS_PAGE) : STATS_PAGE, STATS_PAGE);
  const out = new URLSearchParams();
  out.set('isAggregate', aggregate);
  out.set('isGame', isGame);
  out.set('sort', JSON.stringify(sort));
  out.set('start', p.get('start') ?? '0');
  out.set('limit', String(limit));
  const fact = p.get('factCayenneExp');
  if (fact) out.set('factCayenneExp', fact);
  out.set('cayenneExp', clauses.join(' and '));
  return `${url.origin}${url.pathname}?${out.toString().replace(/\+/g, '%20')}`;
}

type Opts = { revalidate: number; timeoutMs?: number; headers?: Record<string, string>; concurrency?: number };
type Page<T> = { data: T[]; total: number };

/* eslint-disable @typescript-eslint/no-explicit-any */
async function page<T>(url: string, start: number, o: Opts): Promise<Page<T> | null> {
  try {
    const res = await fetch(canonicalStatsUrl(`${url}${url.includes('?') ? '&' : '?'}limit=${STATS_PAGE}&start=${start}`), {
      headers: o.headers,
      next: externalCache(o.revalidate),
      signal: AbortSignal.timeout(o.timeoutMs ?? 8_000),
    } as RequestInit);
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: T[]; total?: number };
    const data = body.data ?? [];
    return { data, total: typeof body.total === 'number' ? body.total : data.length };
  } catch {
    return null;
  }
}

// Every row of one report, or [] if any page failed: a table missing some
// players would rank everyone wrongly, and callers treat [] as "no table".
export async function statsRows<T = any>(url: string, o: Opts): Promise<T[]> {
  const base = url.replace(/([?&])(limit|start)=[^&]*&?/g, '$1').replace(/[?&]$/, '');
  const sorted = /[?&]sort=/.test(base) ? base : `${base}${base.includes('?') ? '&' : '?'}sort=playerId`;

  const first = await page<T>(sorted, 0, o);
  if (!first) return [];
  const starts: number[] = [];
  for (let s = STATS_PAGE; s < first.total; s += STATS_PAGE) starts.push(s);

  const rest: (Page<T> | null)[] = new Array(starts.length);
  let next = 0;
  const worker = async () => {
    while (next < starts.length) {
      const i = next++;
      rest[i] = await page<T>(sorted, starts[i], o);
    }
  };
  await Promise.all(Array.from({ length: Math.min(o.concurrency ?? 2, starts.length) }, worker));
  if (rest.some(p => !p)) return [];
  return [first, ...(rest as Page<T>[])].flatMap(p => p.data);
}
