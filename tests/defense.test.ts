import { describe, expect, it } from 'vitest';
import { addGame, apiShifts, defenseView, emptyState, gameOnIce, htmlShifts, relText, relative, type GameOnIce } from '@/lib/defense';

// A tiny game: away team 1 (goalie 10, skaters 11–15 + spare 16), home team 2
// (goalie 20, skaters 21–25). Everyone plays the first 100 s of period 1; then
// skater 16 replaces 15 for the next 100 s.
const rosterSpots = [
  ...[10, 11, 12, 13, 14, 15, 16].map(id => ({ playerId: id, teamId: 1, sweaterNumber: id, positionCode: id === 10 ? 'G' : 'C', firstName: { default: 'A' }, lastName: { default: `P${id}` } })),
  ...[20, 21, 22, 23, 24, 25].map(id => ({ playerId: id, teamId: 2, sweaterNumber: id, positionCode: id === 20 ? 'G' : 'D', firstName: { default: 'H' }, lastName: { default: `P${id}` } })),
];
const shiftRow = (playerId: number, teamId: number, a: string, b: string) => ({ typeCode: 517, period: 1, playerId, teamId, startTime: a, endTime: b });
const shiftRows = [
  ...[10, 11, 12, 13, 14].map(p => shiftRow(p, 1, '00:00', '03:20')),
  shiftRow(15, 1, '00:00', '01:40'), shiftRow(16, 1, '01:40', '03:20'),
  ...[20, 21, 22, 23, 24, 25].map(p => shiftRow(p, 2, '00:00', '03:20')),
  { typeCode: 505, period: 1, playerId: 11, teamId: 1, startTime: '00:50', endTime: null },
];
const shot = (t: string, shooter: number, code = '1551') => ({ typeDescKey: 'shot-on-goal', situationCode: code, periodDescriptor: { number: 1 }, timeInPeriod: t, details: { shootingPlayerId: shooter } });
const pbp = {
  id: 99, gameDate: '2026-12-01', awayTeam: { id: 1, abbrev: 'AAA' }, homeTeam: { id: 2, abbrev: 'HHH' }, rosterSpots,
  plays: [shot('00:30', 21), shot('00:40', 22), shot('02:30', 21), shot('02:40', 11), shot('02:50', 21, '1451')],
};

describe('one game', () => {
  const g = gameOnIce(pbp, apiShifts(shiftRows))!;

  it('counts 5-on-5 seconds and attempts against for whoever was on the ice', () => {
    // Skater 15: 100 s on, two home attempts against; 16 got the third.
    expect(g.players[15]).toEqual({ toi: 100, ca: 2, offToi: 100, offCa: 1 });
    expect(g.players[16]).toEqual({ toi: 100, ca: 1, offToi: 100, offCa: 2 });
    expect(g.players[11]).toEqual({ toi: 200, ca: 3, offToi: 0, offCa: 0 });
    // The away attempt counts against the home skaters; the 4-on-5 one counts for nobody.
    expect(g.players[21]).toEqual({ toi: 200, ca: 1, offToi: 0, offCa: 0 });
    expect(g.players[10]).toBeUndefined(); // goalies aren't ranked
  });

  it('reads the HTML time-on-ice report the same way', () => {
    const html = `<td class="playerHeading + border">15 P15, A</td><td>1</td><td>1</td><td>0:00 / 20:00</td><td>1:40 / 18:20</td><td>01:40</td>`;
    expect(htmlShifts(html, 1, new Map([[15, 15]]))).toEqual([{ playerId: 15, teamId: 1, start: 0, end: 100 }]);
  });
});

describe('state and ranking', () => {
  // Player 1 gives up few attempts, player 2 many; both on team AAA, five games.
  const game = (gameId: number, date: string, p1: [number, number], p2: [number, number]): GameOnIce => ({
    gameId, date,
    players: {
      1: { toi: 900, ca: p1[0], offToi: 1800, offCa: p1[1] },
      2: { toi: 900, ca: p2[0], offToi: 1800, offCa: p2[1] },
    },
    roster: {
      1: { playerId: 1, teamId: 1, sweaterNumber: 1, positionCode: 'D', name: 'Shut Down', team: 'AAA' },
      2: { playerId: 2, teamId: 1, sweaterNumber: 2, positionCode: 'C', name: 'Leaky One', team: 'AAA' },
    },
  });
  const dates = ['2026-11-25', '2026-11-27', '2026-11-29', '2026-12-01', '2026-12-03'];
  const st = emptyState('20262027');
  dates.forEach((d, i) => addGame(st, game(i + 1, d, [8, 40], [20, 28])));

  it('adds each game once', () => {
    addGame(st, game(1, '2026-11-25', [8, 40], [20, 28]));
    expect(Object.keys(st.games)).toHaveLength(5);
    expect(st.totals[1]).toEqual([4500, 40, 9000, 200]);
  });

  it('ranks by attempts against with him on the ice, relative to his team without him', () => {
    const v = defenseView(st);
    expect(v.asOf).toBe('2026-12-03');
    expect(v.rows.map(r => r.name)).toEqual(['Shut Down', 'Leaky One']);
    // On: 8 per 900 s; off: 40 per 1800 s → (8/900 − 40/1800) / (40/1800) = −60 %.
    expect(v.rows[0].rel).toBeCloseTo(-0.6);
    expect(v.rows[0].seasonRel).toBeCloseTo(-0.6);
    expect(v.rows[0].toiPerGame).toBe(15);
    expect(v.rows[0].href).toBe('/players/1/shut-down');
  });

  it('needs five games, 60 minutes and a recent game', () => {
    const few = emptyState('20262027');
    dates.slice(0, 4).forEach((d, i) => addGame(few, game(i + 1, d, [8, 40], [20, 28])));
    expect(defenseView(few).rows).toEqual([]);
    // A sixth game for player 2 only, three weeks later: player 1 is no longer current.
    const late = structuredClone(st);
    addGame(late, { ...game(9, '2026-12-24', [1, 1], [20, 28]), players: { 2: { toi: 900, ca: 20, offToi: 1800, offCa: 28 } } });
    expect(defenseView(late).rows.map(r => r.name)).toEqual(['Leaky One']);
  });

  it('reads as a share', () => {
    expect(relative([900, 0, 1800, 0])).toBeNull();
    expect(relText(-0.224)).toEqual({ pct: 22, word: 'fewer' });
    expect(relText(0.08)).toEqual({ pct: 8, word: 'more' });
    expect(relText(0.001)).toEqual({ pct: 0, word: 'same' });
  });
});
