import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { requireIngestAuth } from '@/lib/ingest-auth';
import { currentSeason } from '@/lib/nhl-api';
import { statsRows } from '@/lib/nhl-stats-api';
import { addGame, apiShifts, defenseView, emptyState, gameOnIce, htmlShifts, type Shift } from '@/lib/defense';
import { loadState, saveState, saveView } from '@/lib/defense-store';

// The defensive ranking's pipeline step (lib/defense.ts). Adds every finished
// regular-season game not yet in the state — newest first, up to `limit` per
// call — then saves the state and the ranking (ops_state, lib/defense-store.ts).
//   GET ?limit=40          add up to 40 games, save
//   GET ?limit=0           rebuild the ranking from the saved state only
// Returns { added, remaining }: the worker calls again while games remain
// (the first run backfills the season in a few calls).

export const maxDuration = 300;
const BUDGET_MS = 240_000;
const UA = { 'User-Agent': 'Mozilla/5.0 (momentum. defense ranking)' };

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json() as Promise<T>;
}
async function text(url: string): Promise<string> {
  const res = await fetch(url, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

// Shifts from the API, or from the HTML reports when the API has none (a third
// of games in Dec 2026).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function shiftsFor(gameId: number, pbp: any): Promise<{ shifts: Shift[]; source: 'api' | 'html' }> {
  const api = apiShifts((await json<{ data: unknown[] }>(`https://api.nhle.com/stats/rest/en/shiftcharts?cayenneExp=gameId=${gameId}`)).data ?? []);
  if (api.length >= 100) return { shifts: api, source: 'api' };
  const id = String(gameId), season = `${id.slice(0, 4)}${Number(id.slice(0, 4)) + 1}`;
  const out: Shift[] = [];
  for (const [side, team] of [['TH', pbp.homeTeam.id], ['TV', pbp.awayTeam.id]] as const) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const byNumber = new Map<number, number>((pbp.rosterSpots ?? []).filter((r: any) => r.teamId === team).map((r: any) => [r.sweaterNumber, r.playerId]));
    out.push(...htmlShifts(await text(`https://www.nhl.com/scores/htmlreports/${season}/${side}${id.slice(4)}.HTM`), team, byNumber));
  }
  return { shifts: out, source: 'html' };
}

export async function GET(req: NextRequest) {
  const authError = requireIngestAuth(req);
  if (authError) return authError;
  const t0 = Date.now();
  const season = currentSeason();
  const limit = Math.max(0, Math.min(80, Number(req.nextUrl.searchParams.get('limit') ?? 40)));

  let saved: Awaited<ReturnType<typeof loadState>>;
  try {
    saved = await loadState(season);
  } catch (e) {
    // Never start over from an empty state because the store was slow.
    return NextResponse.json({ error: `state unreadable: ${e instanceof Error ? e.message : e}`, ms: Date.now() - t0 }, { status: 503 });
  }
  const st = saved ?? emptyState(season);
  let added = 0, remaining = 0, html = 0;
  const errors: string[] = [];

  if (limit > 0) {
    // Every finished regular-season game so far: one row per team per game.
    const rows = await statsRows<{ gameId: number; gameDate: string }>(
      `https://api.nhle.com/stats/rest/en/team/summary?isAggregate=false&isGame=true&sort=${encodeURIComponent(JSON.stringify([{ property: 'gameId', direction: 'DESC' }, { property: 'teamId', direction: 'ASC' }]))}&cayenneExp=${encodeURIComponent(`gameTypeId=2 and seasonId=${season}`)}`,
      { revalidate: 0, timeoutMs: 15_000 },
    );
    const todo = [...new Map(rows.map(r => [r.gameId, r.gameDate])).entries()]
      .filter(([id]) => !st.games[id])
      .sort((a, b) => b[1].localeCompare(a[1]) || b[0] - a[0]);
    for (const [gameId] of todo.slice(0, limit)) {
      if (Date.now() - t0 > BUDGET_MS) break;
      try {
        const pbp = await json<{ gameState?: string }>(`https://api-web.nhle.com/v1/gamecenter/${gameId}/play-by-play`);
        if (pbp.gameState !== 'OFF' && pbp.gameState !== 'FINAL') continue;
        const { shifts, source } = await shiftsFor(gameId, pbp);
        const g = gameOnIce(pbp, shifts);
        if (!g) { errors.push(`${gameId}: no shifts`); continue; }
        addGame(st, g);
        added++;
        if (source === 'html') html++;
      } catch (e) {
        errors.push(`${gameId}: ${e instanceof Error ? e.message : e}`);
      }
    }
    remaining = todo.length - added;
  }

  const view = defenseView(st);
  try {
    if (added) await saveState(st);
    if (view.rows.length) await saveView(view);
  } catch (e) {
    return NextResponse.json({ error: `not saved: ${e instanceof Error ? e.message : e}`, added, ms: Date.now() - t0 }, { status: 503 });
  }
  // Just this one page (no database behind it), so a "being built" render
  // cached while the store was slow is replaced right away.
  if (view.rows.length) revalidatePath('/hot/defense');
  return NextResponse.json({
    added, fromHtml: html, remaining, games: Object.keys(st.games).length, ranked: view.rows.length, asOf: view.asOf,
    errors: errors.slice(0, 10), ms: Date.now() - t0,
  });
}
