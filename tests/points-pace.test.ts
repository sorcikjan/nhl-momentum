import { describe, expect, it } from 'vitest';
import { buildPace, paceAnswer, paceOf, trendLine } from '@/lib/points-pace';

const p = (id: number, points: number, gp: number, last5: { games: number; points: number } | null = null, pos = 'C') =>
  ({ id, name: `P${id}`, team: 'EDM', pos, gp, goals: 0, assists: points, points, last5 });

describe('points pace', () => {
  it('projects over 82 games, only over the games his team has left', () => {
    expect(paceOf(70, 37)).toBe(155);
    expect(paceOf(32, 21, 38)).toBe(99); // missed 17 games: 32 + 32/21 × 44
    expect(paceOf(0, 0)).toBe(0);
  });
  it('lists pacers from 80 up, best first, skipping tiny samples and goalies', () => {
    const v = buildPace([p(1, 70, 37), p(2, 40, 36), p(3, 12, 6), p(4, 50, 40), p(5, 60, 35, null, 'G')]);
    expect(v.rows.map(r => r.id)).toEqual([1, 4, 2]); // 155, 103, 91
    expect(v.onPace).toBe(2);
    expect(paceAnswer(v)).toBe('2 players are on pace for 100 points. P1 leads, on pace for 155.');
  });
  it('says whether the pace is holding over the last five games', () => {
    const v = buildPace([p(1, 50, 37, { games: 5, points: 11 }), p(2, 50, 37, { games: 5, points: 3 }), p(3, 50, 37, { games: 5, points: 7 })]);
    const by = Object.fromEntries(v.rows.map(r => [r.id, r]));
    expect(trendLine(by[1])).toBe('Speeding up: 11 points in his last 5. At that rate he finishes with 149.');
    expect(trendLine(by[2])).toBe('Slowing down: 3 points in his last 5. At that rate he finishes with 77.');
    expect(trendLine(by[3])).toBe('Holding steady: 7 points in his last 5.');
  });
  it('answers plainly when nobody is on pace', () => {
    expect(paceAnswer(buildPace([p(1, 30, 37)]))).toBe('Nobody is on pace for 100 points yet this season.');
  });
});
