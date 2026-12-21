import { describe, it, expect } from 'vitest';
import { sumTeamGames,
  allWeeks, buildWeek, coldNote, hotNote, isMonday, isPublishedWeek, latestWeek, lede, seasonOf, weekEnd, weekLabel,
  type GoalieRow, type SkaterRow, type TeamRow,
} from '@/lib/hot-week';

const at = (s: string) => Date.parse(s);

describe('weeks', () => {
  it('Mondays only', () => {
    expect(isMonday('2026-12-07')).toBe(true);
    expect(isMonday('2026-12-08')).toBe(false);
    expect(isMonday('2026-02-30')).toBe(false);
    expect(isMonday('nope')).toBe(false);
  });

  it('a week goes live the Monday after, at 10:00 UTC', () => {
    expect(latestWeek(at('2026-12-14T09:59:00Z'))).toBe('2026-11-30');
    expect(latestWeek(at('2026-12-14T10:00:00Z'))).toBe('2026-12-07');
    expect(latestWeek(at('2026-12-20T23:00:00Z'))).toBe('2026-12-07');
    expect(latestWeek(at('2026-12-21T03:00:00Z'))).toBe('2026-12-07');
  });

  it('labels, ends, seasons', () => {
    expect(weekEnd('2026-12-07')).toBe('2026-12-13');
    expect(weekLabel('2026-12-07')).toBe('Dec 7–13');
    expect(weekLabel('2026-11-30')).toBe('Nov 30–Dec 6');
    expect(seasonOf('2026-12-07')).toBe('20262027');
    expect(seasonOf('2027-02-01')).toBe('20262027');
  });

  it('published weeks run from the first full week to the latest', () => {
    const now = at('2026-10-20T12:00:00Z');
    expect(allWeeks(now)).toEqual(['2026-10-12', '2026-10-05']);
    expect(isPublishedWeek('2026-10-12', now)).toBe(true);
    expect(isPublishedWeek('2026-10-19', now)).toBe(false); // not over yet
    expect(isPublishedWeek('2026-09-28', now)).toBe(false); // before the first week
  });
});

describe('notes', () => {
  const base = { pos: 'C', gp: 4, goals: 2, assists: 2, shots: 10, shotsPerGame: 2.5, seasonShotsPerGame: 2.4 };
  it('hot: defenseman goals, more shots, assists, else goals on shots', () => {
    expect(hotNote({ ...base, pos: 'D', goals: 5 })).toBe('5 goals from the blue line');
    expect(hotNote({ ...base, shotsPerGame: 4.7, seasonShotsPerGame: 3.0 })).toBe('4.7 shots a game, up from 3.0');
    expect(hotNote({ ...base, goals: 3, assists: 8 })).toBe('8 assists in 4 games');
    expect(hotNote(base)).toBe('2 goals on 10 shots');
  });
  it('cold: fewer shots first, then no goals', () => {
    expect(coldNote({ goals: 0, shots: 7, shotsPerGame: 1.75, seasonShotsPerGame: 3.5 })).toBe('1.8 shots a game, down from 3.5');
    expect(coldNote({ goals: 0, shots: 6, shotsPerGame: 2, seasonShotsPerGame: 2.3 })).toBe('No goals on 6 shots');
    expect(coldNote({ goals: 1, shots: 1, shotsPerGame: 0.33, seasonShotsPerGame: 0.5 })).toBe('1 goal on 1 shot');
  });
});

const sk = (id: number, name: string, gp: number, g: number, a: number, shots: number, pos = 'C', team = 'NJD'): SkaterRow =>
  ({ playerId: id, skaterFullName: name, positionCode: pos, teamAbbrevs: team, gamesPlayed: gp, goals: g, assists: a, points: g + a, shots });
const go = (id: number, name: string, gs: number, w: number, l: number, sv: number, team = 'CBJ'): GoalieRow =>
  ({ playerId: id, goalieFullName: name, teamAbbrevs: team, gamesStarted: gs, wins: w, losses: l, otLosses: 0, savePct: sv, shotsAgainst: 60 });
const tm = (id: number, name: string, gp: number, w: number, l: number, otl: number, gf: number, ga: number): TeamRow =>
  ({ teamId: id, teamFullName: name, gamesPlayed: gp, wins: w, losses: l, otLosses: otl, goalsFor: gf, goalsAgainst: ga, pointPct: (2 * w + otl) / (2 * gp) });

describe('buildWeek', () => {
  const view = buildWeek('2026-12-07', {
    weekSkaters: [
      sk(1, 'Luke Evangelista', 4, 3, 8, 8, 'R'),
      sk(2, 'Brandon Montour', 4, 5, 3, 8, 'D', 'SEA'),
      sk(3, 'Kirill Kaprizov', 3, 1, 1, 6, 'L', 'MIN'),
      sk(4, 'Tage Thompson', 4, 0, 1, 7, 'C', 'BUF'),
      sk(5, 'Two Games', 2, 4, 4, 9),
      sk(6, 'Depth Guy', 3, 0, 0, 2),
    ],
    seasonSkaters: [
      sk(1, 'Luke Evangelista', 32, 10, 16, 77, 'R'),
      sk(2, 'Brandon Montour', 32, 12, 16, 61, 'D', 'SEA'),
      sk(3, 'Kirill Kaprizov', 32, 20, 31, 87, 'L', 'MIN'),
      sk(4, 'Tage Thompson', 30, 15, 17, 105, 'C', 'BUF'),
      sk(5, 'Two Games', 30, 10, 10, 60),
      sk(6, 'Depth Guy', 30, 2, 3, 30),
    ],
    weekGoalies: [go(10, 'Jet Greaves', 2, 2, 0, 0.949), go(11, 'Leevi Merilainen', 2, 0, 2, 0.795, 'VAN'), go(12, 'One Start', 1, 1, 0, 1)],
    seasonGoalies: [go(10, 'Jet Greaves', 15, 8, 6, 0.893), go(11, 'Leevi Merilainen', 12, 4, 7, 0.879, 'VAN')],
    weekTeams: [
      tm(1, 'New Jersey Devils', 4, 4, 0, 0, 26, 9),
      tm(23, 'Vancouver Canucks', 4, 0, 4, 0, 8, 18),
      tm(54, 'Vegas Golden Knights', 3, 2, 0, 1, 12, 6),
    ],
    teams: { 'New Jersey Devils': { abbrev: 'NJD', common: 'Devils' } },
  });

  it('hot: most points, 3+ games, with links and a note', () => {
    expect(view.hot.map(h => h.name)).toEqual(['Luke Evangelista', 'Brandon Montour', 'Kirill Kaprizov', 'Tage Thompson', 'Depth Guy']);
    expect(view.hot[0].href).toBe('/players/1/luke-evangelista');
    expect(view.hot[0].perGame).toBe(2.75);
    expect(view.hot[1].note).toBe('5 goals from the blue line');
  });

  it('cold: scorers below their season, never also hot', () => {
    const v = buildWeek('2026-12-07', { ...viewInput(), }, 2);
    expect(v.hot.map(h => h.id)).toEqual([1, 2]);
    expect(v.cold.map(c => c.name)).toEqual(['Kirill Kaprizov', 'Tage Thompson']);
    expect(v.cold[1].note).toBe('1.8 shots a game, down from 3.5');
  });

  it('goalies need two starts; teams by points %, perfect and winless marked', () => {
    expect(view.bestGoalie?.name).toBe('Jet Greaves');
    expect(view.bestGoalie?.seasonSavePct).toBe(0.893);
    expect(view.worstGoalie?.name).toBe('Leevi Merilainen');
    expect(view.bestTeams.map(t => t.common)).toEqual(['Devils', 'Vegas Golden Knights', 'Vancouver Canucks']);
    expect(view.bestTeams[0]).toMatchObject({ perfect: true, record: '4–0–0', href: '/teams/1/new-jersey-devils', abbrev: 'NJD' });
    expect(view.worstTeams[0]).toMatchObject({ name: 'Vancouver Canucks', winless: true });
  });

  it('lede: the best team and the coldest scorers, in numbers', () => {
    expect(view.lede).toBe('The Devils won all four of their games and scored 26 goals.');
  });

  function viewInput() {
    return {
      weekSkaters: [sk(1, 'A', 4, 3, 8, 8), sk(2, 'B', 4, 5, 3, 8, 'D'), sk(3, 'Kirill Kaprizov', 3, 1, 1, 6), sk(4, 'Tage Thompson', 4, 0, 1, 7)],
      seasonSkaters: [sk(1, 'A', 32, 10, 16, 77), sk(2, 'B', 32, 12, 16, 61, 'D'), sk(3, 'Kirill Kaprizov', 32, 20, 31, 87), sk(4, 'Tage Thompson', 30, 15, 17, 105)],
      weekGoalies: [], seasonGoalies: [], weekTeams: [], teams: {},
    };
  }
});

describe('lede', () => {
  it('names the cold trio with their points', () => {
    const c = (name: string, points: number) => ({ name, points }) as never;
    expect(lede(undefined, [c('Kirill Kaprizov', 2), c('Kyle Connor', 1), c('Tage Thompson', 1)]))
      .toBe('Kirill Kaprizov, Kyle Connor and Tage Thompson managed 4 points between them.');
  });
});

describe('sumTeamGames', () => {
  it('adds a team\'s game rows and computes points %', () => {
    const g = (teamId: number, w: number, l: number, otl: number, gf: number, ga: number) =>
      ({ teamId, teamFullName: `T${teamId}`, gamesPlayed: 1, wins: w, losses: l, otLosses: otl, goalsFor: gf, goalsAgainst: ga, points: w * 2 + otl });
    const rows = sumTeamGames([g(1, 1, 0, 0, 4, 2), g(1, 0, 0, 1, 2, 3), g(2, 0, 1, 0, 1, 5)]);
    expect(rows).toEqual([
      { teamId: 1, teamFullName: 'T1', gamesPlayed: 2, wins: 1, losses: 0, otLosses: 1, goalsFor: 6, goalsAgainst: 5, pointPct: 0.75 },
      { teamId: 2, teamFullName: 'T2', gamesPlayed: 1, wins: 0, losses: 1, otLosses: 0, goalsFor: 1, goalsAgainst: 5, pointPct: 0 },
    ]);
  });
});
