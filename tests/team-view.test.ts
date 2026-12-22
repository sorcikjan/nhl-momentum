import { describe, expect, it } from 'vitest';
import fx from './fixtures/team-edm-2026-11-27.json';
import {
  divisionRows, faqOf, hotOf, ladderOf, leadersOf, nationGroups, ordinal, outOfLineup, pointsAfterEachGame,
  raceLines, resultOf, runOf, verdictOf, type ResultTile,
} from '@/lib/team-view';

/* eslint-disable @typescript-eslint/no-explicit-any */
const href = (a: string) => `/teams/x/${a.toLowerCase()}`;
const rows = divisionRows(fx.standings as any[], 'EDM', href);
const finished = (fx.schedule as any[]).filter(g => g.gameType === 2 && ['OFF', 'FINAL'].includes(g.gameState));
const results = finished.map(g => resultOf(g, 'EDM'));

describe('team page — standings', () => {
  it('the division in order, the team marked, every team linked', () => {
    expect(rows.map(r => r.abbrev)).toEqual(['EDM', 'VGK', 'ANA', 'CGY', 'SJS', 'SEA', 'LAK', 'VAN']);
    expect(rows[0]).toMatchObject({ place: 1, me: true, pts: 38, record: '17-6-4', gd: 22 });
    expect(rows.every(r => r.href)).toBe(true);
  });
  it('an unknown team gets no rows', () => {
    expect(divisionRows(fx.standings as any[], 'XXX', href)).toEqual([]);
  });
});

describe('team page — results and the race', () => {
  it('reads wins, regulation losses and overtime/shootout losses from our side', () => {
    const last4 = results.slice(-4);
    expect(last4.map(r => `${r.result}${r.score}`)).toEqual(['L1–3', 'L4–7', 'O4–5', 'L3–5']);
    expect(last4[2].ot).toBe('SO');
    expect(last4[3].home).toBe(true);
    expect(last4[3].href).toMatch(/^\/games\//);
  });
  it('points after each game end at the standings total', () => {
    const pts = pointsAfterEachGame(fx.schedule as any[], 'EDM');
    expect(pts[0]).toBe(0);
    expect(pts.length - 1).toBe(27);
    expect(pts[pts.length - 1]).toBe(38);
  });
  it('the nearest rival is the team below the leader, above anyone else', () => {
    const lines = raceLines({ EDM: [0, 2], VGK: [0, 1], ANA: [0, 0] }, rows);
    expect(lines.find(l => l.rival)?.abbrev).toBe('VGK');
    const four = raceLines({ ANA: [0], CGY: [0], SJS: [0] }, rows.map(r => ({ ...r, me: r.abbrev === 'CGY' })));
    expect(four.find(l => l.rival)?.abbrev).toBe('ANA');
  });
});

describe('team page — the sentence', () => {
  const t = (r: ResultTile['result']) => ({ result: r }) as ResultTile;
  it('names a winless run and a winning streak, nothing in between', () => {
    expect(runOf(results)).toBe('without a win in their last four games');
    expect(runOf([t('L'), t('W'), t('W'), t('W')])).toBe('on a three-game winning streak');
    expect(runOf([t('W'), t('L'), t('W')])).toBeNull();
  });
  it('leader: points clear of the second team, and the run', () => {
    expect(verdictOf(rows, 'Pacific', results, '6–3–1')).toBe('1st in the Pacific, 3 points clear of Golden Knights — but without a win in their last four games.');
  });
  it('chaser: points behind the leader with games in hand', () => {
    const r = rows.map(x => ({ ...x, me: x.abbrev === 'SEA' }));
    expect(verdictOf(r, 'Pacific', [t('W'), t('L')], '5–4–1')).toBe('6th in the Pacific, 15 points behind Oilers with five games in hand — 5–4–1 in their last ten.');
  });
  it('before the first game', () => {
    expect(verdictOf(rows.map(r => ({ ...r, gp: 0 })), 'Pacific', [], '0–0–0')).toBe("The Pacific season hasn't started yet.");
  });
});

describe('team page — league comparison', () => {
  it('ranks all 32 teams, lower is better for goals against', () => {
    const gf = ladderOf(fx.summary as any[], 22, 'goalsForPerGame', 'Goals scored a game', true, 'dec')!;
    expect(gf.values).toHaveLength(32);
    expect(gf.values[0]).toBeGreaterThanOrEqual(gf.values[31]);
    expect(gf.rank).toBe(3);
    const ga = ladderOf(fx.summary as any[], 22, 'goalsAgainstPerGame', 'Goals allowed a game', false, 'dec')!;
    expect(ga.values[0]).toBeLessThanOrEqual(ga.values[31]);
    expect(ga.rank).toBe(13);
  });
  it('no ladder for a team the report lacks', () => {
    expect(ladderOf(fx.summary as any[], 999, 'goalsForPerGame', 'x', true, 'dec')).toBeNull();
  });
});

describe('team page — players', () => {
  it('leaders: points, goals, assists, goalie wins, each linked', () => {
    const l = leadersOf(fx.skaters as any[], fx.goalies as any[]);
    expect(l.map(x => `${x.label} ${x.last} ${x.value}`)).toEqual(['POINTS McDavid 59', 'GOALS Draisaitl 23', 'ASSISTS McDavid 45', 'WINS Levi 10']);
    expect(l.every(x => x.href.startsWith('/players/'))).toBe(true);
  });
  it('who is hot: top three by Heat, only players we rate', () => {
    const ids = Object.fromEntries((fx.skaters as any[]).map(p => [p.lastName.default, p.playerId]));
    const h = hotOf(fx.skaters as any[], { [ids.Podkolzin]: 54, [ids.Kapanen]: 51, [ids.McDavid]: 42, [ids.Draisaitl]: 41 });
    expect(h.map(x => `${x.name} ${x.heat}`)).toEqual(['Vasily Podkolzin 54', 'Kasperi Kapanen 51', 'Connor McDavid 42']);
  });
  it('out of the lineup: missed games from the box scores, no-shows this season last', () => {
    const roster = fx.roster as any[];
    const id = (last: string) => roster.find(p => p.lastName.default === last).id;
    const everyone = new Set<number>(roster.map(p => p.id));
    const without = (...names: string[]) => new Set([...everyone].filter(x => !names.map(id).includes(x)));
    const played = [without('Hyman', 'Savoie'), without('Savoie'), without('Savoie')];
    const gp = new Map<number, number>([[id('Hyman'), 14], [id('Savoie'), 0]]);
    expect(outOfLineup(roster, played, gp)).toEqual([
      { name: 'Zach Hyman', href: expect.stringMatching(/^\/players\//), note: 'missed 1 game', long: false },
      { name: 'Matt Savoie', href: expect.stringMatching(/^\/players\//), note: 'no games this season', long: true },
    ]);
    expect(outOfLineup(roster, [], gp)).toEqual([]);
    // No season table (club-stats failed): never claim "no games this season".
    expect(outOfLineup(roster, played, new Map()).map(o => o.note)).toEqual(['missed 1 game', 'missed 3+ games']);
  });
  it('countries we have nation pages for, linked', () => {
    const n = nationGroups(fx.roster as any[]);
    expect(n.map(g => `${g.code} ${g.names.join(',')}`)).toEqual(['SWE Hallander,Janmark,Ekholm', 'FIN Kapanen', 'DEU Draisaitl', 'DNK Andersen']);
    expect(n.find(g => g.code === 'DEU')?.path).toBe('/deutsche-in-der-nhl');
  });
});

describe('team page — quick answers', () => {
  it('standings, record, top scorer and next game, in plain sentences', () => {
    const faq = faqOf({
      common: 'Oilers', division: 'Pacific', conference: 'Western', updated: 'Nov 27, 2026',
      tiles: [{ value: '1st', sub: 'Pacific' }, { value: '38', sub: 'points' }, { value: '17–6–4', sub: 'record' }, { value: '+22', sub: 'goal diff' }],
      confPlace: 2, leaguePlace: 3, me: rows[0],
      form: { tiles: [], record: '6–3–1', goals: '30–30', home: '7–4–2', road: '10–2–2' },
      leaders: leadersOf(fx.skaters as any[], fx.goalies as any[]),
      next: { label: 'vs Seattle', when: 'Tonight', href: '/games/1', tonight: true },
    });
    expect(faq).toEqual([
      { q: 'Where are the Oilers in the standings?', a: '1st in the Pacific, 2nd in the West and 3rd in the NHL with 38 points (Nov 27, 2026).' },
      { q: "What is the Oilers' record?", a: '17–6–4 after 27 games: 7–4–2 at home, 10–2–2 on the road.' },
      { q: 'Who leads the Oilers in scoring?', a: 'Connor McDavid, 59 points (14 goals, 45 assists).' },
      { q: 'When do the Oilers play next?', a: 'Tonight, at home against Seattle.' },
    ]);
  });
  it('ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 32].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '32nd']);
  });
});
