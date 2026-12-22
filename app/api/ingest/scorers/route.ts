import { NextRequest, NextResponse } from 'next/server';
import { requireIngestAuth } from '@/lib/ingest-auth';
import { etDate, fetchScorers } from '@/lib/scorers-data';
import { addNight, emptyRecord, nightResults, readNight, RECORD_KEY, saveNight, saveRecord, type LiveRecord } from '@/lib/scorers-record';
import { supabaseAdmin } from '@/lib/supabase';

// Nightly (pipeline phase 'scorers', lib/scorers-record.ts): grade last
// night's saved chances against who scored, then save tonight's chances before
// any game starts. Two small ops_state rows a night; NHL API otherwise.
// ?date=YYYY-MM-DD overrides "tonight" (New York date) for a rerun.

export const maxDuration = 120;

const dayBefore = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

export async function GET(req: NextRequest) {
  const denied = requireIngestAuth(req);
  if (denied) return denied;
  const today = req.nextUrl.searchParams.get('date') ?? etDate();
  const out: Record<string, unknown> = { today };
  try {
    // 1. Grade last night, once.
    const last = dayBefore(today);
    const night = await readNight(last);
    if (!night) out.graded = 'no picks saved';
    else {
      // A failed read must not start the record over: throw instead.
      const { data, error } = await supabaseAdmin.from('ops_state').select('value').eq('key', RECORD_KEY).maybeSingle();
      if (error) throw new Error(`ops_state read record: ${error.message}`);
      const rec = (data?.value as LiveRecord | undefined) ?? emptyRecord();
      if (rec.dates.includes(last)) out.graded = 'already';
      else {
        const r = await nightResults(last);
        if (!r.finished) out.graded = 'games not final';
        else {
          const next = addNight(rec, night, r.scorers, r.played);
          await saveRecord(next);
          out.graded = { date: last, nights: next.dates.length, topTen: next.topTen };
        }
      }
    }
    // 2. Save tonight's chances, unless a game has already started (a later
    // save would know the lineups the earlier one didn't: keep the first).
    const tonight = await fetchScorers(today, 99);
    const started = tonight.games.some(g => Date.parse(g.start) <= Date.now());
    if (!tonight.games.length) out.saved = 'no games';
    else if (started && await readNight(today)) out.saved = 'kept the pre-game save';
    else {
      const picks = tonight.games.flatMap(g => g.picks).sort((a, b) => b.chance - a.chance)
        .map(p => ({ id: p.id, name: p.name, team: p.team, chance: Math.round(p.chance * 10_000) / 10_000 }));
      await saveNight({ date: today, picks });
      out.saved = picks.length;
    }
    return NextResponse.json(out);
  } catch (e) {
    return NextResponse.json({ ...out, error: String(e) }, { status: 500 });
  }
}
