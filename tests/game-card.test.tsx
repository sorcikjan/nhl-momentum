import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { GameCard } from '@/components/game/GameCard';
import { cardPlayers, lastName, markGameOfTheNight, withTeamHeat, type GameCardData } from '@/lib/game-card';
import type { KeyPlayer } from '@/lib/key-players';

const kp = (id: number, name: string, heat: number, team: string): KeyPlayer =>
  ({ playerId: id, name, href: `/players/${id}/x`, photo: null, team, pos: 'C', heat, line: '' });

describe('cardPlayers', () => {
  it('fills photos and keeps the Heat order', () => {
    const r = cardPlayers([kp(1, 'Matvei Michkov', 59, 'PHI'), kp(2, 'Trevor Zegras', 45, 'PHI')], new Map([[1, 'm.png']]), null);
    expect(r).toEqual([
      { playerId: 1, name: 'Matvei Michkov', href: '/players/1/x', photo: 'm.png', heat: 59, rank: null, stat: null },
      { playerId: 2, name: 'Trevor Zegras', href: '/players/2/x', photo: null, heat: 45, rank: null, stat: null },
    ]);
  });
  it('shows three, even when given a deeper pool', () => {
    const r = cardPlayers([1, 2, 3, 4, 5].map(i => kp(i, `P ${i}`, 90 - i, 'X')), new Map(), null);
    expect(r.map(p => p.playerId)).toEqual([1, 2, 3]);
  });
  it('after the game: the top-Heat players who actually played, with what they did', () => {
    // #2 was scratched (no box-score row): skip him, take the next one who dressed.
    const stats = new Map([[1, { goals: 2, assists: 1 }], [3, { goals: 0, assists: 0 }], [4, { goals: 0, assists: 1 }]]);
    const r = cardPlayers([1, 2, 3, 4, 5].map(i => kp(i, `P ${i}`, 90 - i, 'X')), new Map(), stats);
    expect(r.map(p => p.playerId)).toEqual([1, 3, 4]);
    expect(r.map(p => p.stat)).toEqual(['2G 1A', '–', '1A']);
  });
  it('picked by pre-game Heat, shown with today’s — what the profile says', () => {
    // Batherson went in at 99, scored nothing, and his five-game window lost a hat trick.
    const r = cardPlayers([kp(1, 'Drake Batherson', 99, 'OTT'), kp(2, 'P 2', 70, 'OTT')], new Map(), null, { 1: 56 });
    expect(r.map(p => p.heat)).toEqual([56, 70]);
  });
});

describe('lastName', () => {
  it('keeps multi-word last names', () => {
    expect(lastName('Tage Van Thompson')).toBe('Van Thompson');
    expect(lastName('Pelé')).toBe('Pelé');
  });
});

const side = (abbrev: string, name: string, extra: Partial<GameCardData['home']> = {}): GameCardData['home'] => ({
  abbrev, name, score: null, pct: null,
  players: [
    { playerId: abbrev.length * 10 + 1, name: 'Matvei Michkov', href: '/p/1', photo: 'https://x/1.png', heat: 59, stat: null },
    { playerId: abbrev.length * 10 + 2, name: 'Trevor Zegras', href: '/p/2', photo: null, heat: 45, rank: null, stat: null },
    { playerId: abbrev.length * 10 + 3, name: 'Travis Konecny', href: '/p/3', photo: null, heat: 30, stat: null },
  ],
  ...extra,
});
const upcoming: GameCardData = {
  id: 1, href: '/games/1/phi-at-buf', state: 'FUT', startTimeUTC: '2026-10-21T23:30:00Z',
  away: side('PHI', 'Philadelphia', { pct: 35 }), home: side('BUF', 'Buffalo', { pct: 65 }),
  pick: { abbrev: 'BUF', pct: 65 }, pickResult: null,
};

describe('GameCard', () => {
  it('upcoming: time, our pick, each side\'s win %, three players per team with Heat', () => {
    const out = renderToStaticMarkup(<GameCard g={upcoming} />);
    expect(out).toContain('7:30 PM ET');
    expect(out).toContain('BUF 65%');
    expect(out).toContain('35%');
    expect(out).toContain('Philadelphia');
    expect(out.match(/data-card-player/g)).toHaveLength(6);
    expect(out).toContain('Michkov');
    expect(out).toContain('>14 min<'); // Heat 59
    expect(out).toContain('https://x/1.png');
    expect(out).toContain('grid-cols-2');
  });
  it('final: score, pick result and what each player did — same layout', () => {
    const fin: GameCardData = {
      ...upcoming, state: 'OFF', pickResult: 'hit',
      away: side('PHI', 'Philadelphia', { score: 2 }),
      home: { ...side('BUF', 'Buffalo', { score: 4 }), players: side('BUF', 'Buffalo').players.map((p, i) => ({ ...p, stat: ['2G 1A', '–', '1A'][i] })) },
    };
    const out = renderToStaticMarkup(<GameCard g={fin} />);
    expect(out).toContain('FINAL');
    expect(out).toContain('PICK HIT');
    expect(out).toContain('>4<');
    expect(out).toContain('2G 1A');
        expect(out.match(/data-card-player/g)).toHaveLength(6);
    expect(out).not.toContain('7:30 PM ET');
  });
  it('live: LIVE marker and the score', () => {
    const out = renderToStaticMarkup(<GameCard g={{ ...upcoming, state: 'LIVE', away: side('PHI', 'Philadelphia', { score: 1 }), home: side('BUF', 'Buffalo', { score: 0 }) }} />);
    expect(out).toContain('LIVE');
    expect(out).toContain('>1<');
  });
  it('never shows watchability; the game of the night gets its badge', () => {
    const out = renderToStaticMarkup(<GameCard g={{ ...upcoming, watchability: 74, marquee: true }} />);
    expect(out).not.toContain('WATCHABILITY');
    expect(out).not.toContain('>74<');
    expect(out).toContain('★ GAME OF THE NIGHT');
    expect(renderToStaticMarkup(<GameCard g={{ ...upcoming, watchability: 74 }} />)).not.toContain('GAME OF THE NIGHT');
  });
  it('shows no team-level minutes per point (a team has no such number)', () => {
    const g: GameCardData = { ...upcoming, away: { ...upcoming.away, teamHeat: 79 }, home: { ...upcoming.home, teamHeat: null } };
    const out = renderToStaticMarkup(<GameCard g={g} />);
    expect(out).not.toMatch(/min a point/);
  });
  it('recap link without nesting links', () => {
    const fin = renderToStaticMarkup(<GameCard g={{ ...upcoming, state: 'OFF', recapHref: '/recaps/x/y' }} />);
    expect(fin).toContain('href="/recaps/x/y"');
    expect(fin).not.toMatch(/<a\s[^>]*>(?:(?!<\/a>)[\s\S])*<a\s/);
  });
  it('reads in order: teams/result first, then the prediction, then the players', () => {
    const out = renderToStaticMarkup(<GameCard g={upcoming} />);
    const team = out.indexOf('Buffalo'), pick = out.indexOf('BUF 65%'), player = out.indexOf('data-card-player');
    expect(team).toBeGreaterThan(-1);
    expect(pick).toBeGreaterThan(team);
    expect(player).toBeGreaterThan(pick);
    expect(out.match(/BUF 65%/g)).toHaveLength(1); // the pick is stated once
  });
  it('final: score before the pick result', () => {
    const fin: GameCardData = { ...upcoming, state: 'OFF', pickResult: 'hit', away: side('PHI', 'Philadelphia', { score: 2 }), home: side('BUF', 'Buffalo', { score: 4 }) };
    const out = renderToStaticMarkup(<GameCard g={fin} />);
    expect(out.indexOf('PICK HIT')).toBeGreaterThan(out.indexOf('>4<'));
  });
  it('a side without players says so instead of leaving a hole', () => {
    const out = renderToStaticMarkup(<GameCard g={{ ...upcoming, away: { ...upcoming.away, players: [] } }} />);
    expect(out).toContain('Lineup pending');
  });
  it('names truncate in the narrow mobile columns', () => {
    expect(renderToStaticMarkup(<GameCard g={upcoming} />)).toContain('truncate');
  });
});

describe('markGameOfTheNight', () => {
  const card = (id: number, watchability: number | null, heats: number[]): GameCardData => ({
    id, href: `/games/${id}/x`, state: 'FUT', startTimeUTC: null, pick: null, pickResult: null, watchability,
    away: { abbrev: 'A', name: 'A', score: null, pct: null, players: heats.map((h, i) => ({ playerId: id * 10 + i, name: 'X', href: '', photo: null, heat: h, stat: null })) },
    home: { abbrev: 'B', name: 'B', score: null, pct: null, players: [] },
  });
  it('picks the most watchable game', () => {
    const cards = [card(1, 70, [90]), card(2, 91, [50]), card(3, 80, [99])];
    markGameOfTheNight(cards);
    expect(cards.map(c => !!c.marquee)).toEqual([false, true, false]);
  });
  it('breaks a tie on the key players\' combined Heat, not start time', () => {
    const cards = [card(1, 91, [100, 100, 71]), card(2, 91, [100, 73, 69, 57, 54, 51].slice(0, 3).concat([]))];
    cards[1].home.players = [54, 51, 0].map((h, i) => ({ playerId: 90 + i, name: 'Y', href: '', photo: null, heat: h, stat: null }));
    markGameOfTheNight(cards);
    expect(cards.map(c => !!c.marquee)).toEqual([false, true]);
  });
  it('needs at least two games', () => {
    const cards = [card(1, 91, [100])];
    markGameOfTheNight(cards);
    expect(cards[0].marquee).toBeFalsy();
  });
  it('withTeamHeat fills both sides', () => {
    const cards = [card(1, null, [])];
    withTeamHeat(cards, { A: 60 });
    expect([cards[0].away.teamHeat, cards[0].home.teamHeat]).toEqual([60, null]);
  });
});
