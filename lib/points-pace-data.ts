// Data for /points-pace: season totals from the NHL stats API (no database)
// and each skater's last five games from our saved rankings (one small read
// every page already shares).
import { fetchRankings } from './data';
import { statsRows } from './nhl-stats-api';
import { buildPace, type PaceInput, type PaceView } from './points-pace';
import { seasonOf, etDate } from './scorers-data';

const REST = 'https://api.nhle.com/stats/rest/en';
const TTL = 6 * 3600;

type Row = { playerId: number; skaterFullName: string; positionCode: string; teamAbbrevs: string | null; gamesPlayed: number; goals: number; assists: number; points: number };

export async function fetchPace(date = etDate()): Promise<PaceView & { date: string }> {
  const season = seasonOf(date);
  const [rows, rankings] = await Promise.all([
    statsRows<Row>(`${REST}/skater/summary?cayenneExp=${encodeURIComponent(`gameTypeId=2 and seasonId=${season}`)}`, { revalidate: TTL }),
    fetchRankings().catch(() => null),
  ]);
  if (!rows.length) throw new Error('NHL stats: no skater table');
  const form = (rankings?.formByPlayer ?? {}) as Record<number, { games: number; goals: number; assists: number }>;
  // A traded player can come back as one row per team: add them up.
  const by = new Map<number, PaceInput>();
  for (const r of rows) {
    const prev = by.get(r.playerId);
    if (prev) { prev.gp += r.gamesPlayed; prev.goals += r.goals; prev.assists += r.assists; prev.points += r.points; continue; }
    const f = form[r.playerId];
    by.set(r.playerId, {
      id: r.playerId, name: r.skaterFullName, team: (r.teamAbbrevs ?? '').split(',').pop()?.trim() ?? '', pos: r.positionCode,
      gp: r.gamesPlayed, goals: r.goals, assists: r.assists, points: r.points,
      last5: f ? { games: f.games, points: f.goals + f.assists } : null,
    });
  }
  // A team's games so far ≈ the most any of its skaters has played.
  const teamGp = new Map<string, number>();
  for (const p of by.values()) teamGp.set(p.team, Math.max(teamGp.get(p.team) ?? 0, p.gp));
  for (const p of by.values()) p.teamGp = teamGp.get(p.team);
  return { ...buildPace([...by.values()]), date };
}
