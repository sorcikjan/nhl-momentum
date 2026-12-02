import { describe, it, expect } from 'vitest';
import { skaterStories, goalieStories, pickStories, mmss, svPct, type SkaterGame, type GoalieGame, type Story } from '@/lib/what-changed';

const P = { id: 1, first: 'Jiří', last: 'Kulich', team: 'BUF', photo: null };
const day = (i: number) => new Date(Date.UTC(2026, 9, 10) + i * 2 * 86_400_000).toISOString().slice(0, 10);
const sk = (toi: number, g = 0, a = 0) => ({ toi, goals: g, assists: a });
const season = (games: { toi: number; goals: number; assists: number }[]): SkaterGame[] =>
  games.map((x, i) => ({ date: day(i), teamId: 7, ...x }));
const latestOf = (rows: { date: string }[]) => rows[rows.length - 1].date;
const text = (s: Story) => s.pre + s.hi + s.post;

describe('formats', () => {
  it('ice time and save percentage', () => {
    expect(mmss(1113)).toBe('18:33');
    expect(mmss(816.4)).toBe('13:36');
    expect(svPct(0.9397)).toBe('.940');
    expect(svPct(0.885)).toBe('.885');
  });
});

describe('skaterStories', () => {
  it('bigger role: minutes up, goals in the sentence', () => {
    const rows = season([...Array(14).fill(sk(816)), sk(1050, 1), sk(1298, 1), sk(1100, 1), sk(1150, 1, 1), sk(1116, 0, 1)]);
    const s = skaterStories(P, rows, latestOf(rows)).find(x => x.kind === 'bigger-role')!;
    expect(s.tone).toBe('hot');
    expect(s.tag).toBe('Bigger role');
    expect(text(s)).toBe("Jiří Kulich's ice time jumped from 13:36 to 19:03 a game. He has 4 goals in the last 5.");
    expect(s.hi).toBe('19:03');
  });

  it('slump: a scorer without a point, counted from the season', () => {
    const rows = season([...Array(10).fill(sk(1100, 1, 1)), ...Array(10).fill(sk(1100, 1, 0)), ...Array(6).fill(sk(1120))]);
    const s = skaterStories(P, rows, latestOf(rows)).find(x => x.kind === 'slump')!;
    expect(s.tone).toBe('cold');
    expect(text(s)).toBe('Jiří Kulich has 0 points in 6 games, after 30 in his first 20.');
  });

  it('point streak and scoring streak', () => {
    const rows = season([...Array(10).fill(sk(900)), ...Array(7).fill(sk(950, 1, 1))]);
    const kinds = skaterStories(P, rows, latestOf(rows));
    expect(text(kinds.find(x => x.kind === 'point-streak')!)).toBe('Jiří Kulich has a point in 7 straight games, 14 points in all.');
    expect(text(kinds.find(x => x.kind === 'goal-streak')!)).toBe('Jiří Kulich has scored in 7 straight games, 7 goals in all.');
  });

  it('nothing for a player who has not played for days or has too few games', () => {
    const rows = season([...Array(10).fill(sk(900)), ...Array(7).fill(sk(950, 1, 1))]);
    expect(skaterStories(P, rows, '2026-12-31')).toEqual([]);
    expect(skaterStories(P, rows.slice(0, 11), latestOf(rows.slice(0, 11)))).toEqual([]);
  });

  it('points when there are fewer than 2 goals', () => {
    const rows = season([...Array(14).fill(sk(800)), sk(1100), sk(1100), sk(1100, 0, 1), sk(1100, 1, 0), sk(1100, 0, 1)]);
    const s = skaterStories(P, rows, latestOf(rows)).find(x => x.kind === 'bigger-role')!;
    expect(s.post).toBe(' a game. He has 3 points in the last 5.');
  });
});

describe('goalieStories', () => {
  const G = { ...P, first: 'Andrei', last: 'Vasilevskiy', team: 'TBL' };
  const starts = (list: [number, number][]): GoalieGame[] => list.map(([shots, ga], i) => ({ date: day(i), teamId: 7, shots, goalsAgainst: ga }));
  it('locked in: save % up, relief appearances ignored', () => {
    const rows = starts([...Array(14).fill([25, 3]) as [number, number][], [5, 2], ...Array(5).fill([25, 1]) as [number, number][]]);
    const [s] = goalieStories(G, rows, latestOf(rows));
    expect(text(s)).toBe('Andrei Vasilevskiy has stopped .960 of shots in his last 5 starts, up from .880.');
  });
});

describe('pickStories', () => {
  const mk = (playerId: number, kind: Story['kind'], score: number, tone: Story['tone'] = 'hot'): Story =>
    ({ kind, tag: '', tone, playerId, first: '', last: '', team: '', photo: null, pre: '', hi: '', post: '', score });
  it('one per player and per kind, and a cold one when there is one', () => {
    const picked = pickStories([
      mk(1, 'bigger-role', 10), mk(1, 'point-streak', 9), mk(2, 'bigger-role', 8),
      mk(3, 'point-streak', 7), mk(4, 'locked-in', 6), mk(5, 'slump', 1, 'cold'),
    ]);
    expect(picked.map(s => s.playerId)).toEqual([1, 3, 5]);
  });
  it('fewer than n when the day has fewer', () => {
    expect(pickStories([mk(1, 'breakout', 3)])).toHaveLength(1);
    expect(pickStories([])).toEqual([]);
  });
});

describe('accented names', () => {
  it('takes the accented variant of the same name, else the default', async () => {
    const { accented, withName } = await import('@/lib/what-changed');
    expect(accented({ default: 'Jiri', cs: 'Jiří', sk: 'Jiří' }, 'x')).toBe('Jiří');
    expect(accented({ default: 'Lafrenière' }, 'x')).toBe('Lafrenière');
    expect(accented({ default: 'Alex', fr: 'Alexandre' }, 'x')).toBe('Alex');
    expect(accented(undefined, 'Jiri')).toBe('Jiri');
    const s = { kind: 'slump', tag: '', tone: 'cold', playerId: 1, first: 'Jiri', last: 'Kulich', team: '', photo: null, pre: "Jiri Kulich's ice time", hi: '', post: '', score: 0 } as const;
    expect(withName({ ...s }, 'Jiří', 'Kulich').pre).toBe("Jiří Kulich's ice time");
  });
});
