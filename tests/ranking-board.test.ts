import { describe, expect, it } from 'vitest';
import { badgeTier, defenseEntries, goalieEntries, ordinal } from '@/lib/ranking-board';
import type { DefenseRow } from '@/lib/defense';
import type { GoalieHotRow } from '@/lib/goalie-hot-view';

describe('ranking board', () => {
  it('places read as ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 101, 112].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '101st', '112th']);
  });
  it('badges stop at 100', () => {
    expect([1, 10, 11, 100, 101].map(badgeTier)).toEqual(['top', 'top', 'mid', 'mid', 'none']);
  });
  it('defense and goalie rows say it in a sentence', () => {
    const d = { rank: 5, playerId: 1, name: 'A B', team: 'MIN', pos: 'R', href: '/players/1/a-b', rel: 0.12, seasonRel: 0, toiPerGame: 14.4, games: 5 } satisfies DefenseRow;
    expect(defenseEntries([d])[0]).toMatchObject({ pos: 'RW', line: 'Opponents shoot 12% more', sub: 'Season: same as team · 14 min a game at 5-on-5', photo: 'https://assets.nhle.com/mugs/nhl/latest/1.png' });
    const g = { rank: 60, playerId: 2, name: 'G K', team: 'CAR', href: '/players/2/g-k', starts: 5, svPct: 0.871, gaa: 3.4, record: '1–4–0', seasonSvPct: 0.9, seasonGames: 12, vsSeason: -29, vsLeague: -20, goalsSaved: -2.94, seasonGoalsSaved: -0.4 } as GoalieHotRow;
    expect(goalieEntries([g])[0]).toMatchObject({ line: '2.9 goals allowed above average', sub: 'Season: −0.4 · .871 save % · 1–4–0' });
  });
});
