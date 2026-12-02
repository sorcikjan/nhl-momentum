import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { requireIngestAuth } from '@/lib/ingest-auth';
import { fetchSkaterIce } from '@/lib/skater-ice';

// Fills power-play and shorthanded ice time, hits and blocked shots on existing
// game_player_stats rows (lib/skater-ice.ts). Runs after the gamelogs phase,
// which writes the rows without these fields.
//   GET ?since=YYYY-MM-DD[&until=YYYY-MM-DD]   (default: the last 3 days)
// Only updates rows that already exist; never creates a row.

export const maxDuration = 60;

const day = (k: number) => new Date(Date.now() + k * 86_400_000).toISOString().slice(0, 10);
const isDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export async function GET(req: NextRequest) {
  const authError = requireIngestAuth(req);
  if (authError) return authError;

  const qs = req.nextUrl.searchParams;
  const since = isDate(qs.get('since')) ? qs.get('since')! : day(-3);
  const until = isDate(qs.get('until')) ? qs.get('until')! : day(0);

  let rows;
  try {
    rows = await fetchSkaterIce(since, until);
  } catch (e) {
    return NextResponse.json({ error: `nhl stats api: ${e}` }, { status: 502 });
  }
  if (rows.length === 0) return NextResponse.json({ since, until, fetched: 0, updated: 0 });

  // Rows we have: only those get the four fields.
  const gameIds = [...new Set(rows.map(r => r.game_id))];
  const { data: existing, error: readError } = await supabaseAdmin
    .from('game_player_stats').select('game_id, player_id').in('game_id', gameIds).limit(20_000);
  if (readError) return NextResponse.json({ error: `read: ${readError.message}` }, { status: 500 });
  const have = new Set((existing ?? []).map(r => `${r.game_id}:${r.player_id}`));
  const updates = rows.filter(r => have.has(`${r.game_id}:${r.player_id}`));

  const errors: string[] = [];
  let updated = 0;
  for (let i = 0; i < updates.length; i += 200) {
    const batch = updates.slice(i, i + 200);
    const { error } = await supabaseAdmin.from('game_player_stats').upsert(batch, { onConflict: 'game_id,player_id' });
    if (error) errors.push(`batch ${i}: ${error.message}`); else updated += batch.length;
  }
  return NextResponse.json({ since, until, fetched: rows.length, matched: updates.length, updated, errors });
}
