import { describe, expect, it } from 'vitest';
import { newestCalculatedAt, updatedStamp, whyLine } from '@/lib/hot-why';

const base = { momentum_games: 5, momentum_goals: 1, momentum_assists: 2, momentum_ppm: 1 / 25, season_ppm: 1 / 24, momentum_toi_sec: 5 * 18 * 60, season_toi_sec: 30 * 18 * 60, season_games: 30, season_goals: 8, momentum_shooting_pct: 0.1, season_shooting_pct: 0.1 };

describe('whyLine', () => {
  it('leads with a goal streak against the games before', () => {
    expect(whyLine({ ...base, momentum_goals: 4, season_goals: 14 })).toBe('4 goals in 5 games; he had 10 in his 25 before.');
  });
  it('notes more ice time', () => {
    expect(whyLine({ ...base, momentum_toi_sec: 5 * 21 * 60 })).toBe('Playing 21 min a game, 3 more than his season average.');
  });
  it('compares his rate with the season when twice as fast', () => {
    expect(whyLine({ ...base, momentum_ppm: 1 / 9.4, season_ppm: 1 / 20 })).toBe('Scoring 2.1× as often as over his season, when he needed 20 min a point.');
  });
  it('credits a playmaker', () => {
    expect(whyLine({ ...base, momentum_assists: 6 })).toBe('6 assists in 5 games: he is setting up the goals.');
  });
  it('says plainly when he finishes far above his season', () => {
    expect(whyLine({ ...base, momentum_goals: 3, momentum_shooting_pct: 0.3, season_shooting_pct: 0.12 })).toBe('Scoring on 30% of his shots, his season is 12%.');
  });
  it('falls back to points with correct plurals', () => {
    expect(whyLine({ ...base, momentum_goals: 1, momentum_assists: 0, momentum_ppm: 1 / 30, season_ppm: 1 / 25 })).toBe('1 point in 5 games: 1 goal, 0 assists.');
  });
  it('is empty without games', () => {
    expect(whyLine({ ...base, momentum_games: 0 })).toBe('');
  });
});

describe('updatedStamp', () => {
  it('shows weekday and Eastern time', () => {
    expect(updatedStamp('2026-12-22T11:40:00Z')).toBe('Updated Tue 6:40 AM ET');
  });
  it('picks the newest snapshot', () => {
    expect(newestCalculatedAt([{ calculated_at: '2026-12-21T10:00:00Z' }, { calculated_at: '2026-12-22T11:40:00Z' }, {}])).toBe('2026-12-22T11:40:00Z');
    expect(updatedStamp(null)).toBeNull();
  });
});
