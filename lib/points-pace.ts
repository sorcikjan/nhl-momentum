// "Who's on pace for 100 points": every skater's season pace over 82 games and,
// beside it, the pace of his last five games (prototype approved 2026-12-22).
// Fans search "how many points is X on pace for"; nobody else shows whether
// the pace is holding right now.
export const SEASON_GAMES = 82;
export const MILESTONE = 100;
export const MIN_GP = 10;      // fewer games and a pace is mostly noise
export const SHOW_FROM = 80;   // list everyone pacing for at least this many

export type PaceInput = {
  id: number; name: string; team: string; pos: string;
  gp: number; goals: number; assists: number; points: number;
  // His team's games so far: the games left are 82 minus these, so a player
  // who missed time isn't credited with games he can no longer play.
  teamGp?: number;
  // Last five games played (our rankings); null when not known.
  last5?: { games: number; points: number } | null;
};
export type PaceRow = PaceInput & {
  seasonPace: number;           // points he finishes with at his season rate
  formPace: number | null;      // the same at his last-five rate
  trend: 'up' | 'down' | 'flat' | null;
};
export type PaceView = { rows: PaceRow[]; onPace: number; leader: PaceRow | null };

// Points so far plus his rate over the games his team has left.
export function projectTo(points: number, rate: number, teamGp: number): number {
  return Math.round(points + rate * Math.max(0, SEASON_GAMES - teamGp));
}
export const paceOf = (points: number, gp: number, teamGp = gp) => (gp > 0 ? projectTo(points, points / gp, teamGp) : 0);

export function buildPace(players: PaceInput[]): PaceView {
  const rows: PaceRow[] = players
    .filter(p => p.gp >= MIN_GP && p.pos !== 'G')
    .map(p => {
      const teamGp = Math.max(p.teamGp ?? p.gp, p.gp);
      const seasonPace = paceOf(p.points, p.gp, teamGp);
      const formPace = p.last5 && p.last5.games > 0 ? projectTo(p.points, p.last5.points / p.last5.games, teamGp) : null;
      const gap = formPace == null ? null : formPace - seasonPace;
      return { ...p, seasonPace, formPace, trend: gap == null ? null : gap >= 5 ? 'up' : gap <= -5 ? 'down' : 'flat' } as PaceRow;
    })
    .filter(r => r.seasonPace >= SHOW_FROM)
    .sort((a, b) => b.seasonPace - a.seasonPace || b.points - a.points);
  return { rows, onPace: rows.filter(r => r.seasonPace >= MILESTONE).length, leader: rows[0] ?? null };
}

// The answer in one sentence, for the top of the page and the snippet.
export function paceAnswer(v: PaceView): string {
  if (!v.leader) return 'Nobody is on pace for 100 points yet this season.';
  const n = v.onPace;
  const who = n === 1 ? 'One player is' : `${n} players are`;
  return `${n === 0 ? 'Nobody is' : who} on pace for 100 points. ${v.leader.name} leads, on pace for ${v.leader.seasonPace}.`;
}

// One plain sentence per row: is the pace holding?
export function trendLine(r: PaceRow): string {
  if (r.formPace == null || !r.last5) return `${r.points} points in ${r.gp} games.`;
  const l5 = `${r.last5.points} point${r.last5.points === 1 ? '' : 's'} in his last ${r.last5.games}`;
  if (r.trend === 'up') return `Speeding up: ${l5}. At that rate he finishes with ${r.formPace}.`;
  if (r.trend === 'down') return `Slowing down: ${l5}. At that rate he finishes with ${r.formPace}.`;
  return `Holding steady: ${l5}.`;
}
