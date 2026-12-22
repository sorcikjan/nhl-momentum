import { describe, expect, it } from 'vitest';
import { buildScorers, chanceToScore, leagueRates, opponentFactor, ordinal, reasonFor } from '@/lib/scorers';

const league = { F: { shotsPerGame: 2, shootingPct: 0.12 }, D: { shotsPerGame: 1.5, shootingPct: 0.05 } };

describe('chanceToScore', () => {
  it('a league-average forward gets about 1 − e^(−0.24)', () => {
    const p = chanceToScore({ id: 1, name: 'A', pos: 'C', gp: 30, goals: 7.2, shots: 60 }, league);
    expect(p).toBeCloseTo(1 - Math.exp(-0.24), 3);
  });

  it('pulls a hot small sample toward the league average', () => {
    const lucky = chanceToScore({ id: 1, name: 'A', pos: 'L', gp: 5, goals: 5, shots: 10 }, league);
    expect(lucky).toBeLessThan(0.4); // 1 goal a game raw would be 63%
    expect(lucky).toBeGreaterThan(chanceToScore({ id: 2, name: 'B', pos: 'L', gp: 5, goals: 1, shots: 10 }, league));
  });

  it('defensemen use the defense averages', () => {
    const d = chanceToScore({ id: 1, name: 'A', pos: 'D', gp: 0, goals: 0, shots: 0 }, league);
    expect(d).toBeCloseTo(1 - Math.exp(-1.5 * 0.05), 4);
  });

  it('a leakier opponent raises the chance', () => {
    const s = { id: 1, name: 'A', pos: 'C', gp: 30, goals: 10, shots: 90 };
    expect(chanceToScore(s, league, 1.1)).toBeGreaterThan(chanceToScore(s, league, 1));
  });
});

describe('opponentFactor', () => {
  it('is 1 for an unknown team and shrinks a short sample', () => {
    expect(opponentFactor(undefined, 28)).toBe(1);
    expect(opponentFactor({ gp: 10, shotsAgainstPerGame: 33.6 }, 28)).toBeCloseTo(1.1, 5);
  });
});

describe('leagueRates', () => {
  it('splits forwards from defensemen', () => {
    const r = leagueRates([
      { id: 1, name: 'A', pos: 'C', gp: 10, goals: 3, shots: 20 },
      { id: 2, name: 'B', pos: 'D', gp: 10, goals: 1, shots: 10 },
    ]);
    expect(r.F).toEqual({ shotsPerGame: 2, shootingPct: 0.15 });
    expect(r.D).toEqual({ shotsPerGame: 1, shootingPct: 0.1 });
  });
});

describe('reasonFor', () => {
  const base = { pos: 'C', gp: 37, goals: 29, shotsPerGame: 4.1, shootingPct: 0.19, leagueShootingPct: 0.134, shotsRankPct: 99, opp: 'VGK', oppShotsAllowedRank: 24 };
  it('leads with volume for a top shooter', () => {
    expect(reasonFor(base)).toBe('Shoots 4.1 times a game, more than almost any forward. 29 goals in 37 games.');
  });
  it('then finishing', () => {
    expect(reasonFor({ ...base, shotsRankPct: 90, shootingPct: 0.245 })).toBe('Scores on 25% of his shots; the league average is 13%. 29 goals in 37 games.');
  });
  it('then a leaky opponent', () => {
    expect(reasonFor({ ...base, shotsRankPct: 90, shootingPct: 0.15, oppShotsAllowedRank: 2 })).toBe('VGK allow the 2nd-most shots in the league. 29 goals in 37 games.');
  });
  it('else plain numbers', () => {
    expect(reasonFor({ ...base, shotsRankPct: 90, shootingPct: 0.15, goals: 1 })).toBe('1 goal in 37 games, 4.1 shots a game.');
  });
  it('ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
  });
});

describe('buildScorers', () => {
  const season = [
    { id: 1, name: 'Top Gun', pos: 'C', gp: 30, goals: 20, shots: 120 },
    { id: 2, name: 'Mid Guy', pos: 'L', gp: 30, goals: 8, shots: 60 },
    { id: 3, name: 'New Kid', pos: 'R', gp: 3, goals: 3, shots: 6 },
    { id: 4, name: 'Away Ace', pos: 'C', gp: 30, goals: 15, shots: 100 },
    { id: 5, name: 'Scratched', pos: 'C', gp: 30, goals: 25, shots: 130 },
  ];
  const v = buildScorers({
    date: '2026-12-22',
    games: [{ id: 9, start: '2026-12-23T00:00:00Z', away: 'AAA', home: 'BBB' }, { id: 8, start: '2026-12-23T03:00:00Z', away: 'CCC', home: 'DDD' }],
    season,
    lineups: { BBB: [1, 2, 3], AAA: [4] },
    defense: { AAA: { gp: 30, shotsAgainstPerGame: 30 }, BBB: { gp: 30, shotsAgainstPerGame: 26 } },
  });

  it('only players who dressed last game, with 5+ games, in games that have any', () => {
    expect(v.games).toHaveLength(1);
    expect(v.games[0].picks.map(p => p.id)).toEqual([1, 4, 2]);
  });

  it('top picks across games, with home/away and a reason', () => {
    expect(v.top[0]).toMatchObject({ id: 1, team: 'BBB', opp: 'AAA', home: true });
    expect(v.top[1]).toMatchObject({ id: 4, team: 'AAA', opp: 'BBB', home: false, oppShotsAllowedRank: 2 });
    expect(v.top.every(p => p.reason.length > 0)).toBe(true);
  });
});
