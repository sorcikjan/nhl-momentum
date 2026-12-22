// The live track record for /goal-scorers: every night the pipeline saves the
// chance it gave each skater before the games (one ops_state row a night), and
// the next night grades it against who actually scored. The page shows the
// running record next to the picks, so the numbers are judged in public.
//
// Until LIVE_MIN_NIGHTS are graded, the page shows the backtest (RECORD in
// lib/scorers.ts) and says so.
import { supabaseAdmin } from './supabase';

export const LIVE_MIN_NIGHTS = 14;
export const nightKey = (date: string) => `scorers/night/${date}`;
export const RECORD_KEY = 'scorers/record';
const BIN = 0.05; // calibration buckets of 5 points

export type NightPick = { id: number; name: string; team: string; chance: number };
export type Night = { date: string; picks: NightPick[] }; // all eligible skaters, best first
export type GradedPick = NightPick & { scored: boolean };
export type Bin = { lo: number; n: number; said: number; scored: number }; // said = sum of chances
export type LiveRecord = {
  since: string; through: string; dates: string[];
  topTen: { n: number; scored: number };
  all: { n: number; scored: number };
  bins: Bin[];
  lastNight: { date: string; top: GradedPick[] } | null;
};

export const emptyRecord = (): LiveRecord => ({ since: '', through: '', dates: [], topTen: { n: 0, scored: 0 }, all: { n: 0, scored: 0 }, bins: [], lastNight: null });

// Adds one graded night; a night already in the record is left alone, so a
// rerun of the pipeline never counts it twice. Players who didn't play
// (scratched, hurt) are dropped: they had no chance to score.
export function addNight(rec: LiveRecord, night: Night, scorers: Set<number>, played: Set<number>): LiveRecord {
  if (rec.dates.includes(night.date)) return rec;
  const graded: GradedPick[] = night.picks.filter(p => played.has(p.id)).map(p => ({ ...p, scored: scorers.has(p.id) }));
  if (!graded.length) return rec;
  const top = [...graded].sort((a, b) => b.chance - a.chance).slice(0, 10);
  const bins = new Map(rec.bins.map(b => [b.lo, { ...b }]));
  for (const p of graded) {
    const lo = Math.round(Math.floor(p.chance / BIN) * BIN * 100) / 100;
    const b = bins.get(lo) ?? { lo, n: 0, said: 0, scored: 0 };
    b.n++; b.said += p.chance; b.scored += p.scored ? 1 : 0;
    bins.set(lo, b);
  }
  const dates = [...rec.dates, night.date].sort();
  return {
    since: dates[0], through: dates[dates.length - 1], dates,
    topTen: { n: rec.topTen.n + top.length, scored: rec.topTen.scored + top.filter(p => p.scored).length },
    all: { n: rec.all.n + graded.length, scored: rec.all.scored + graded.filter(p => p.scored).length },
    bins: [...bins.values()].sort((a, b) => a.lo - b.lo),
    lastNight: !rec.lastNight || night.date >= rec.lastNight.date ? { date: night.date, top } : rec.lastNight,
  };
}

// ─── Storage (ops_state) ────────────────────────────────────────────────────

async function read<T>(key: string): Promise<T | null> {
  const { data, error } = await supabaseAdmin.from('ops_state').select('value').eq('key', key).maybeSingle();
  if (error) throw new Error(`ops_state read ${key}: ${error.message}`);
  return (data?.value as T | undefined) ?? null;
}

async function write(key: string, value: unknown): Promise<void> {
  const { error } = await supabaseAdmin.from('ops_state').upsert({ key, value, saved_at: new Date().toISOString() });
  if (error) throw new Error(`ops_state write ${key}: ${error.message}`);
}

export const readNight = (date: string) => read<Night>(nightKey(date));
export const saveNight = (night: Night) => write(nightKey(night.date), night);
export const saveRecord = (rec: LiveRecord) => write(RECORD_KEY, rec);

// For the page: null when there's nothing yet or the database is down (the
// page then shows the backtest).
export async function readRecord(): Promise<LiveRecord | null> {
  try { return await read<LiveRecord>(RECORD_KEY); } catch { return null; }
}

// Who played and who scored (not counting shootouts) in one night's finished games.
/* eslint-disable @typescript-eslint/no-explicit-any */
export async function nightResults(date: string): Promise<{ scorers: Set<number>; played: Set<number>; finished: boolean }> {
  const res = await fetch(`https://api-web.nhle.com/v1/score/${date}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`NHL score ${res.status}`);
  const games = ((await res.json()).games ?? []).filter((g: any) => g.gameType === 2);
  const scorers = new Set<number>(), played = new Set<number>();
  let finished = true;
  for (const g of games) {
    if (!['OFF', 'FINAL'].includes(g.gameState)) { finished = false; continue; }
    for (const goal of g.goals ?? []) if (goal.periodDescriptor?.periodType !== 'SO' && goal.playerId) scorers.add(goal.playerId);
    const b = await fetch(`https://api-web.nhle.com/v1/gamecenter/${g.id}/boxscore`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    if (!b.ok) throw new Error(`NHL boxscore ${b.status}: ${g.id}`);
    const box = await b.json();
    for (const side of ['awayTeam', 'homeTeam']) {
      const p = box.playerByGameStats?.[side] ?? {};
      for (const x of [...(p.forwards ?? []), ...(p.defense ?? [])]) played.add(x.playerId);
    }
  }
  return { scorers, played, finished };
}

// ─── What the page says ─────────────────────────────────────────────────────

export type RecordSummary = {
  live: boolean;            // false: the backtest
  topTenPct: number; basePct: number;
  sinceLabel: string;       // "Nov 1"
  playerGames: number;
  calibration: { said: string; happened: number }[]; // e.g. 20–25% → 22
  lastNight: LiveRecord['lastNight'];
};

const monthDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function summarize(live: LiveRecord | null, backtest: { since: string; playerGames: number; topTenScoredPct: number; leagueScoredPct: number; calibration: [number, number][] }): RecordSummary {
  if (live && live.dates.length >= LIVE_MIN_NIGHTS && live.topTen.n && live.all.n) {
    const cal = live.bins.filter(b => b.n >= 100 && (Math.abs(b.lo - 0.2) < 1e-9 || Math.abs(b.lo - 0.4) < 1e-9))
      .map(b => ({ said: `${Math.round(b.lo * 100)}–${Math.round(b.lo * 100) + 5}%`, happened: Math.round((100 * b.scored) / b.n) }));
    return {
      live: true,
      topTenPct: Math.round((100 * live.topTen.scored) / live.topTen.n),
      basePct: Math.round((100 * live.all.scored) / live.all.n),
      sinceLabel: monthDay(live.since), playerGames: live.all.n, calibration: cal, lastNight: live.lastNight,
    };
  }
  return {
    live: false,
    topTenPct: backtest.topTenScoredPct, basePct: backtest.leagueScoredPct,
    sinceLabel: monthDay(backtest.since), playerGames: backtest.playerGames,
    calibration: backtest.calibration.filter(([s]) => s < 30 || s > 40).map(([s, h]) => ({ said: `${Math.floor(s / 5) * 5}–${Math.floor(s / 5) * 5 + 5}%`, happened: Math.round(h) })),
    lastNight: live?.lastNight ?? null,
  };
}
