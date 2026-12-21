import { NextRequest, NextResponse } from 'next/server';
import { requireIngestAuth } from '@/lib/ingest-auth';
import { currentSeason } from '@/lib/nhl-api';
import { buildCareerBase, careerBaseSaved, saveCareerBase } from '@/lib/career-base';

// The career table behind the profile radar (lib/career-base.ts). Built once a
// season: a no-op when this season's table is saved, unless ?force=1.

export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const denied = requireIngestAuth(req);
  if (denied) return denied;
  const season = currentSeason();
  try {
    if (req.nextUrl.searchParams.get('force') !== '1' && await careerBaseSaved(season)) return NextResponse.json({ season, skipped: true });
    const rows = await buildCareerBase(season);
    const saved = await saveCareerBase(season, rows);
    return NextResponse.json({ season, saved });
  } catch (e) {
    return NextResponse.json({ season, error: String(e) }, { status: 500 });
  }
}
