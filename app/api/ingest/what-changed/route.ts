import { NextRequest, NextResponse } from 'next/server';
import { getStore } from '@netlify/blobs';
import { supabaseAdmin } from '@/lib/supabase';
import { requireIngestAuth } from '@/lib/ingest-auth';
import { currentSeason } from '@/lib/nhl-api';
import { WHAT_CHANGED_KEY, WHAT_CHANGED_STORE, type WhatChangedSaved } from '@/lib/what-changed-store';
import { accented, goalieStories, pickDaily, remember, skaterStories, withName, type GoalieGame, type Person, type SkaterGame, type Story } from '@/lib/what-changed';

// Picks the homepage's "What changed" stories (lib/what-changed.ts) from this
// season's regular-season games and saves them to Blobs. Runs once a day in the
// pipeline, after gamelogs. Reads ~20k rows in pages of 1,000; the homepage
// never queries for this.
//   GET            pick and save
//   GET ?dry=1     pick and return all candidates, save nothing

export const maxDuration = 60;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function all<T>(query: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 60_000; from += 1000) {
    const { data, error } = await query(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function GET(req: NextRequest) {
  const authError = requireIngestAuth(req);
  if (authError) return authError;
  const dry = req.nextUrl.searchParams.get('dry') === '1';

  const y = currentSeason().slice(0, 4);
  const [lo, hi] = [Number(`${y}020001`), Number(`${y}029999`)];
  try {
    const [games, skaters, goalies, players, teams] = await Promise.all([
      all<{ id: number; game_date: string }>((f, t) => supabaseAdmin.from('games').select('id, game_date')
        .gte('id', lo).lte('id', hi).in('game_state', ['FINAL', 'OFF']).order('id').range(f, t)),
      all<{ game_id: number; player_id: number; team_id: number; toi_seconds: number; goals: number; assists: number }>((f, t) =>
        supabaseAdmin.from('game_player_stats').select('game_id, player_id, team_id, toi_seconds, goals, assists')
          .gte('game_id', lo).lte('game_id', hi).order('game_id').order('player_id').range(f, t)),
      all<{ game_id: number; player_id: number; team_id: number; shots_against: number; goals_against: number }>((f, t) =>
        supabaseAdmin.from('game_goalie_stats').select('game_id, player_id, team_id, shots_against, goals_against')
          .gte('game_id', lo).lte('game_id', hi).order('game_id').order('player_id').range(f, t)),
      all<{ id: number; first_name: string; last_name: string; headshot_url: string | null }>((f, t) =>
        supabaseAdmin.from('players').select('id, first_name, last_name, headshot_url').order('id').range(f, t)),
      all<{ id: number; abbrev: string }>((f, t) => supabaseAdmin.from('teams').select('id, abbrev').order('id').range(f, t)),
    ]);

    const dateOf = new Map(games.map(g => [g.id, g.game_date]));
    const abbrev = new Map(teams.map(t => [t.id, t.abbrev]));
    const people = new Map(players.map(p => [p.id, p]));
    const latest = games.reduce((m, g) => (g.game_date > m ? g.game_date : m), '');
    const person = (id: number, teamId: number): Person | null => {
      const p = people.get(id);
      return p ? { id, first: p.first_name, last: p.last_name, team: abbrev.get(teamId) ?? '', photo: p.headshot_url } : null;
    };

    const bySkater = new Map<number, SkaterGame[]>();
    for (const r of skaters) {
      const date = dateOf.get(r.game_id);
      if (!date) continue;
      const list = bySkater.get(r.player_id) ?? [];
      list.push({ date, teamId: r.team_id, toi: r.toi_seconds ?? 0, goals: r.goals ?? 0, assists: r.assists ?? 0 });
      bySkater.set(r.player_id, list);
    }
    const byGoalie = new Map<number, GoalieGame[]>();
    for (const r of goalies) {
      const date = dateOf.get(r.game_id);
      if (!date) continue;
      const list = byGoalie.get(r.player_id) ?? [];
      list.push({ date, teamId: r.team_id, shots: r.shots_against ?? 0, goalsAgainst: r.goals_against ?? 0 });
      byGoalie.set(r.player_id, list);
    }

    const candidates: Story[] = [];
    for (const [id, rows] of bySkater) {
      rows.sort((a, b) => a.date.localeCompare(b.date));
      const p = person(id, rows[rows.length - 1].teamId);
      if (p) candidates.push(...skaterStories(p, rows, latest));
    }
    for (const [id, rows] of byGoalie) {
      rows.sort((a, b) => a.date.localeCompare(b.date));
      const p = person(id, rows[rows.length - 1].teamId);
      if (p) candidates.push(...goalieStories(p, rows, latest));
    }
    // A new story every day: yesterday's players give way unless something new
    // happened (lib/what-changed.ts pickDaily). A re-run on the same day ignores
    // its own earlier pick.
    const today = new Date().toISOString().slice(0, 10);
    // Eventual read (strong reads hung, 2026-12-04); a save without history
    // counts its own stories as shown on the day they were saved.
    const prev = await Promise.race([
      getStore({ name: WHAT_CHANGED_STORE }).get(WHAT_CHANGED_KEY, { type: 'json' }).catch(() => null) as Promise<WhatChangedSaved | null>,
      new Promise<null>(resolve => setTimeout(() => resolve(null), 10_000)),
    ]);
    const shown = (prev?.shown ?? remember([], prev?.stories ?? [], (prev?.savedAt ?? today).slice(0, 10)))
      .filter(x => x.date !== today);
    // Names with accents for the picked few (one NHL call each).
    const stories = await Promise.all(pickDaily(candidates, shown, today).map(async s => {
      try {
        const res = await fetch(`https://api-web.nhle.com/v1/player/${s.playerId}/landing`, { signal: AbortSignal.timeout(8_000), cache: 'no-store' });
        if (!res.ok) return s;
        const d = await res.json() as { firstName?: Record<string, string>; lastName?: Record<string, string> };
        return withName(s, accented(d.firstName, s.first), accented(d.lastName, s.last));
      } catch { return s; }
    }));
    if (dry) return NextResponse.json({ latest, candidates: candidates.sort((a, b) => b.score - a.score), stories });

    // An empty pick keeps yesterday's stories rather than blanking the section.
    if (stories.length) {
      const saved: WhatChangedSaved = { through: latest, savedAt: new Date().toISOString(), stories, shown: remember(shown, stories, today) };
      await getStore({ name: WHAT_CHANGED_STORE, consistency: 'strong' }).setJSON(WHAT_CHANGED_KEY, saved);
    }
    return NextResponse.json({ latest, candidates: candidates.length, saved: stories.length, stories: stories.map(s => s.pre + s.hi + s.post) });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
