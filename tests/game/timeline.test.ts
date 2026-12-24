import { describe, expect, it } from 'vitest';
import { gameAnswer, gameTimeline, leadChanges, leagueGoalsPerGame, nextGameAfter, numbersTitle, statBars } from '@/lib/game-timeline';

// St. Louis 7–5 at Florida, 21 Dec 2026 (NHL score feed, the prototype's game).
const seq: [string, number, string, string][] = [
  ['STL', 1, '06:07', 'ev'], ['FLA', 1, '08:10', 'ev'], ['FLA', 1, '16:30', 'ev'], ['STL', 1, '17:58', 'ev'],
  ['STL', 1, '19:06', 'pp'], ['STL', 2, '07:57', 'pp'], ['FLA', 2, '13:00', 'pp'], ['FLA', 2, '19:05', 'pp'],
  ['FLA', 3, '01:50', 'pp'], ['STL', 3, '04:45', 'pp'], ['STL', 3, '15:35', 'ev'], ['STL', 3, '17:40', 'ev'],
];
function feed(goals = seq, extra: Record<string, unknown> = {}) {
  let a = 0, h = 0;
  return {
    games: [{
      id: 1, awayTeam: { abbrev: 'STL' }, homeTeam: { abbrev: 'FLA' }, gameOutcome: { lastPeriodType: 'REG' }, ...extra,
      goals: goals.map(([t, p, time, strength], i) => {
        if (t === 'STL') a++; else h++;
        return { teamAbbrev: t, periodDescriptor: { number: p, periodType: p > 3 ? 'OT' : 'REG' }, timeInPeriod: time, strength, name: { default: `Player ${i}` }, playerId: i, awayScore: a, homeScore: h, highlightClipSharingUrl: `https://nhl.com/video/${i}` };
      }),
    }],
  };
}
const STL = { abbrev: 'STL', place: 'St. Louis' }, FLA = { abbrev: 'FLA', place: 'Florida' };

describe('game timeline', () => {
  it('places goals on game minutes and labels the period', () => {
    const t = gameTimeline(feed(), 1)!;
    expect(t.goals).toHaveLength(12);
    expect(t.goals[0]).toMatchObject({ minute: 6 + 7 / 60, when: '1st 6:07', side: 'away', strength: 'ev' });
    expect(t.goals[8].when).toBe('3rd 1:50');
    expect(t.goals[8].minute).toBeCloseTo(41.83, 1);
    expect(gameTimeline(feed(), 2)).toBeNull();
  });

  it('counts lead changes, ties in between included', () => {
    expect(leadChanges(gameTimeline(feed(), 1)!.goals)).toBe(4);
  });

  it('tells the comeback in one line, as the prototype does', () => {
    expect(gameAnswer(gameTimeline(feed(), 1), STL, FLA)).toBe('Twelve goals, four lead changes: St. Louis scored the last three after Florida led 5–4.');
  });

  it('names the tie-breaking goal when the winner never trailed', () => {
    const t = gameTimeline(feed([['STL', 1, '05:00', 'ev'], ['FLA', 2, '03:00', 'ev'], ['STL', 3, '14:20', 'pp']]), 1);
    expect(gameAnswer(t, STL, FLA)).toBe('Three goals: Player 2 broke a 1–1 tie at 3rd 14:20.');
  });

  it('handles wire-to-wire wins, overtime and shootouts', () => {
    expect(gameAnswer(gameTimeline(feed([['FLA', 1, '02:00', 'ev'], ['FLA', 2, '02:00', 'ev']]), 1), STL, FLA))
      .toBe('Two goals: Florida scored first and never let St. Louis draw level.');
    expect(gameAnswer(gameTimeline(feed([['STL', 1, '02:00', 'ev'], ['FLA', 2, '02:00', 'ev'], ['FLA', 4, '01:12', 'ev']]), 1), STL, FLA))
      .toBe('Three goals: St. Louis led 1–0, then Player 2 won it 1:12 into overtime.');
    expect(gameAnswer(gameTimeline(feed([['STL', 1, '02:00', 'ev'], ['FLA', 2, '02:00', 'ev'], ['STL', 4, '03:05', 'ev']]), 1), STL, FLA))
      .toBe('Three goals: Player 2 won it 3:05 into overtime.');
    expect(gameAnswer(gameTimeline(feed([['STL', 1, '02:00', 'ev'], ['FLA', 2, '02:00', 'ev']], { gameOutcome: { lastPeriodType: 'SO' } }), 1), STL, FLA))
      .toBe('Two goals: tied 1–1 after overtime, decided in a shootout.');
    expect(gameAnswer(null, STL, FLA)).toBeNull();
  });

  it('computes the league goals a game from the standings', () => {
    expect(leagueGoalsPerGame({ standings: [{ goalFor: 100, gamesPlayed: 32 }, { goalFor: 90, gamesPlayed: 30 }] })).toBe(6.1);
    expect(leagueGoalsPerGame(null)).toBeNull();
  });

  it('gives every bar its comparison and titles the numbers by what decided it', () => {
    const stats = [
      { category: 'sog', awayValue: 29, homeValue: 39 },
      { category: 'powerPlay', awayValue: '3/5', homeValue: '3/8' },
      { category: 'faceoffWinningPctg', awayValue: 0.537, homeValue: 0.463 },
      { category: 'hits', awayValue: 11, homeValue: 18 },
    ];
    const names = { away: 'St. Louis', home: 'Florida' };
    const bars = statBars(stats, { away: 7, home: 5 }, names);
    expect(bars.map(b => b.label)).toEqual(['Shots on goal', 'Power play', 'Faceoffs won', 'Hits']);
    expect(bars[0].context).toBe('St. Louis scored on 24% of their shots, Florida on 13%');
    expect(bars[1]).toMatchObject({ awayText: '3/5', homeText: '3/8', context: '6 of the 12 goals came on the power play' });
    expect(bars[2]).toMatchObject({ awayText: '54%', homeText: '46%' });
    expect(numbersTitle(bars, 'away', names)).toBe('Florida shot more, St. Louis finished.');
    expect(numbersTitle(bars, 'home', names)).toBe('Florida outshot St. Louis 39–29.');
  });

  it("finds each team's next game after this one", () => {
    const sched = { games: [
      { id: 9, gameDate: '2026-12-19', gameType: 2, awayTeam: { abbrev: 'STL' }, homeTeam: { abbrev: 'CHI' } },
      { id: 11, gameDate: '2026-12-27', gameType: 2, awayTeam: { abbrev: 'DAL' }, homeTeam: { abbrev: 'STL' } },
      { id: 10, gameDate: '2026-12-22', gameType: 2, awayTeam: { abbrev: 'STL' }, homeTeam: { abbrev: 'TBL' } },
    ] };
    expect(nextGameAfter(sched, '2026-12-21')).toMatchObject({ id: 10, away: 'STL', home: 'TBL' });
    expect(nextGameAfter(sched, '2026-12-30')).toBeNull();
  });
});
