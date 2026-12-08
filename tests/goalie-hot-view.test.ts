import { describe, expect, it } from 'vitest';
import { goalieHotView, goalsSavedText, svPctText, type GoalieStatRow } from '@/lib/goalie-hot-view';

const game = (playerId: number, date: string, sa: number, ga: number, o: Partial<GoalieStatRow> = {}): GoalieStatRow => ({
  playerId, goalieFullName: o.goalieFullName ?? `Goalie ${playerId}`, lastName: o.lastName ?? `${playerId}`,
  teamAbbrev: 'BOS', gameDate: date, gameId: Number(date.replace(/-/g, '')), gamesStarted: 1,
  saves: sa - ga, shotsAgainst: sa, goalsAgainst: ga, timeOnIce: 3600, wins: ga < 3 ? 1 : 0, losses: ga >= 3 ? 1 : 0, otLosses: 0, ...o,
});
const season = (playerId: number, saves: number, sa: number): GoalieStatRow => ({
  playerId, goalieFullName: `Goalie ${playerId}`, lastName: `${playerId}`, teamAbbrevs: 'BOS',
  gamesPlayed: 15, saves, shotsAgainst: sa, goalsAgainst: sa - saves,
});

describe('goalieHotView', () => {
  it('ranks by goals saved over the last five starts, against season and league', () => {
    const v = goalieHotView(
      [season(1, 900, 1000), season(2, 880, 1000)],
      [
        ...['2026-11-01', '2026-11-03', '2026-11-05', '2026-11-07', '2026-11-09', '2026-11-11'].map((d, i) => game(1, d, 30, i === 0 ? 10 : 1)),
        ...['2026-11-02', '2026-11-04', '2026-11-06'].map(d => game(2, d, 30, 3)),
      ],
    );
    expect(v.leagueSvPct).toBeCloseTo(0.89);
    expect(v.rows.map(r => r.playerId)).toEqual([1, 2]);
    const top = v.rows[0];
    // The oldest start (10 goals) falls outside the last five.
    expect(top.starts).toBe(5);
    expect(svPctText(top.svPct)).toBe('.967');
    expect(top.vsSeason).toBe(67);
    expect(top.vsLeague).toBe(77);
    expect(top.record).toBe('5–0–0');
    expect(top.gaa).toBeCloseTo(1);
    // 145 saves on 150 shots, an average goalie (.890) makes 133.5.
    expect(top.goalsSaved).toBeCloseTo(11.5);
    // Season: 900 saves on 1,000 shots = +10 in 15 games, +3.3 per five.
    expect(top.seasonGoalsSaved).toBeCloseTo(3.33, 1);
  });

  it('a busy goalie saves more goals than a quiet one at the same save %', () => {
    const v = goalieHotView([season(1, 900, 1000), season(2, 880, 1000)], [
      ...['2026-11-01', '2026-11-03', '2026-11-05'].map(d => game(1, d, 20, 1)),
      ...['2026-11-02', '2026-11-04', '2026-11-06'].map(d => game(2, d, 40, 2)),
    ]);
    expect(v.rows[0].svPct).toBeCloseTo(v.rows[1].svPct);
    expect(v.rows.map(r => r.playerId)).toEqual([2, 1]);
  });

  it('writes goals saved with a sign', () => {
    expect(goalsSavedText(6.84)).toBe('+6.8');
    expect(goalsSavedText(-1.25)).toBe('−1.3');
    expect(goalsSavedText(0.01)).toBe('±0.0');
  });

  it('leaves out goalies with too few starts and relief appearances', () => {
    const v = goalieHotView([season(1, 900, 1000)], [
      game(1, '2026-11-01', 30, 0), game(1, '2026-11-02', 30, 0),
      game(1, '2026-11-03', 10, 0, { gamesStarted: 0 }),
    ]);
    expect(v.rows).toEqual([]);
  });

  it('builds the profile link from the name', () => {
    const v = goalieHotView([season(8478048, 900, 1000)], ['2026-11-01', '2026-11-02', '2026-11-03'].map(d =>
      game(8478048, d, 30, 2, { goalieFullName: 'Igor Shesterkin', lastName: 'Shesterkin' })));
    expect(v.rows[0].href).toBe('/players/8478048/igor-shesterkin');
  });

  it('is empty without a season table', () => {
    expect(goalieHotView([], [game(1, '2026-11-01', 30, 0)])).toEqual({ rows: [], leagueSvPct: null });
  });
});
