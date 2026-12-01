// A game our DB still has as unplayed is only a problem once it must be over:
// puck drop plus a long game plus the post-game pipeline. Comparing game_date
// with today's UTC date flagged live evening games after midnight UTC, because
// game_date is the ET date (1 Dec 2026: five games in progress "not recorded").
export const OVERDUE_AFTER_START_MS = 6 * 3_600_000;

export type GameRow = { id: number; game_date: string; game_state: string; start_time_utc: string | null };

export function overdueUnrecorded(rows: GameRow[], now: number): GameRow[] {
  const etToday = new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  return rows.filter(g => {
    if (g.game_state === 'FINAL' || g.game_state === 'OFF') return false;
    const start = g.start_time_utc ? Date.parse(g.start_time_utc) : NaN;
    // No start time: fall back to the ET calendar date (yesterday or earlier).
    return Number.isFinite(start) ? now - start > OVERDUE_AFTER_START_MS : g.game_date < etToday;
  });
}
