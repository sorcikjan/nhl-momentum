import { supabaseAdmin } from './supabase';
import { mergeSkaters, type SkaterRow } from './league-stats';
import { canonicalStatsUrl, STATS_PAGE } from './nhl-stats-api';

// Every skater's NHL regular seasons before the current one, summed: the
// "career" curve on the profile radar (lib/profile-v3.ts, characterAxes).
//
// Since Dec 2026 the NHL stats API refuses a filter on one player
// (GAME_OR_PLAYER_ID, FACT_FILTER), so one profile can no longer ask for its
// own career. It still sums every player over a range of seasons: ~3,500 rows,
// five reports of ~35 pages each. Too slow for a page render, and past seasons
// never change, so the pipeline builds it once a season (phase 'career') and
// saves one small row per player in ops_state; a profile reads only its own.

export const FIRST_SEASON = '20052006'; // the reports' extra stats (hits, ice time splits) start here
export const careerKey = (season: string, id: number) => `career/${season}/${id}`;
export const doneKey = (season: string) => `career/${season}/done`;

export const previousSeason = (season: string) => `${Number(season.slice(0, 4)) - 1}${Number(season.slice(4)) - 1}`;

const REPORTS = ['summary', 'realtime', 'timeonice', 'penalties', 'percentages'] as const;

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

// One report, page by page, slowly: ~175 requests in a row get "429 Too Many
// Requests" from the NHL otherwise. Throws if a page still fails.
async function reportAll(report: string, exp: string, pause: number): Promise<unknown[]> {
  const out: unknown[] = [];
  for (let start = 0; start < 10_000; start += STATS_PAGE) {
    const url = canonicalStatsUrl(`https://api.nhle.com/stats/rest/en/skater/${report}?isAggregate=true&isGame=false&start=${start}&limit=${STATS_PAGE}&cayenneExp=${exp}`);
    let data: unknown[] | null = null;
    for (let attempt = 0; attempt < 4 && !data; attempt++) {
      if (attempt) await wait(5_000 * attempt);
      const res = await fetch(url, { cache: 'no-store', headers: { 'User-Agent': 'Mozilla/5.0 (hockeymomentum.com)' }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
      if (res?.ok) data = ((await res.json()) as { data?: unknown[] }).data ?? [];
    }
    if (!data) throw new Error(`career base: ${report} page ${start} failed`);
    out.push(...data);
    if (data.length < STATS_PAGE) break;
    await wait(pause);
  }
  return out;
}

export async function buildCareerBase(season: string, pause = 300): Promise<SkaterRow[]> {
  const exp = encodeURIComponent(`gameTypeId=2 and seasonId<=${previousSeason(season)} and seasonId>=${FIRST_SEASON}`);
  const reports: unknown[][] = [];
  for (const r of REPORTS) reports.push(await reportAll(r, exp, pause));
  // A short report would save zeros as someone's career: save nothing instead.
  if (!reports.every(r => r.length > 1000)) throw new Error(`career base: short report (${reports.map(r => r.length).join('/')})`);
  const [summary, realtime, toi, penalties, percentages] = reports as Parameters<typeof mergeSkaters>;
  return mergeSkaters(summary, realtime, toi, penalties, percentages, []);
}

export async function careerBaseSaved(season: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from('ops_state').select('key').eq('key', doneKey(season)).maybeSingle();
  if (error) throw new Error(`ops_state read: ${error.message}`);
  return !!data;
}

export async function saveCareerBase(season: string, rows: SkaterRow[]): Promise<number> {
  const at = new Date().toISOString();
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500).map(r => ({ key: careerKey(season, r.id), value: r, saved_at: at }));
    const { error } = await supabaseAdmin.from('ops_state').upsert(chunk);
    if (error) throw new Error(`ops_state write career: ${error.message}`);
  }
  const { error } = await supabaseAdmin.from('ops_state').upsert({ key: doneKey(season), value: { rows: rows.length, at }, saved_at: at });
  if (error) throw new Error(`ops_state write career done: ${error.message}`);
  return rows.length;
}

// One player's row; null when he has no NHL season before this one, or the
// table isn't built yet, or the read fails (the radar then has no career curve).
export async function readCareer(season: string, id: number): Promise<SkaterRow | null> {
  try {
    const { data } = await supabaseAdmin.from('ops_state').select('value').eq('key', careerKey(season, id)).maybeSingle();
    return (data?.value as SkaterRow | undefined) ?? null;
  } catch {
    return null;
  }
}
