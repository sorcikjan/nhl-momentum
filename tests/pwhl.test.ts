import { describe, expect, it } from 'vitest';
import {
  byForm, countryRanks, flagCode, currentSeasonId, lastFive, leagueMinPerPoint, minutesPerPoint,
  parseGame, parseGameLine, parseSkater, parseStandings, parseToi, upcomingWith, type GameLine,
} from '@/lib/pwhl';

const line = (date: string, g: number, a: number, toi: string): GameLine => ({ date, g, a, toiSec: parseToi(toi), opp: 'X', home: true });

describe('pwhl numbers', () => {
  it('parses ice time', () => {
    expect(parseToi('19:55')).toBe(1195);
    expect(parseToi('')).toBe(0);
    expect(parseToi(undefined)).toBe(0);
  });

  it('minutes per point', () => {
    expect(minutesPerPoint(4637, 10)).toBe(7.7);
    expect(minutesPerPoint(1000, 0)).toBeNull();
  });

  it('league rate counts only skaters with ice time', () => {
    expect(leagueMinPerPoint([{ toiSec: 3600, pts: 2 }, { toiSec: 0, pts: 5 }])).toBe(30);
  });

  it('last five takes the five most recent games, oldest first', () => {
    const games = [
      line('2026-12-20', 1, 0, '15:00'), line('2026-12-05', 0, 1, '15:00'), line('2026-12-23', 0, 2, '15:00'),
      line('2026-12-09', 0, 0, '15:00'), line('2026-12-13', 0, 1, '15:00'), line('2026-12-01', 3, 3, '15:00'),
    ];
    const r = lastFive({ id: '1', name: 'A', team: 'SEA', teamId: '8', isD: false, photo: null, country: 'Canada' }, games);
    expect(r.gp).toBe(5);
    expect(r.series).toEqual([1, 0, 1, 1, 2]);
    expect(r.pts).toBe(5);
    expect(r.minPerPoint).toBe(15);
    expect(r.last).toBe('2026-12-23');
  });

  it('sorts by minutes per point, pointless last', () => {
    const base = { id: '', team: '', teamId: '', photo: null, country: '', isD: false, g: 0, a: 0, pts: 1, series: [], last: null };
    const rows = [
      { ...base, name: 'none', gp: 5, minPerPoint: null },
      { ...base, name: 'slow', gp: 5, minPerPoint: 40 },
      { ...base, name: 'fast', gp: 5, minPerPoint: 8 },
    ].sort(byForm);
    expect(rows.map(r => r.name)).toEqual(['fast', 'slow', 'none']);
  });

  it('ranks countries with ties', () => {
    const r = countryRanks([{ country: 'Canada' }, { country: 'Canada' }, { country: 'Czechia' }, { country: 'Sweden' }]);
    expect(r.find(x => x.country === 'Czechia')).toEqual({ country: 'Czechia', count: 1, rank: 2 });
    expect(r.find(x => x.country === 'Sweden')?.rank).toBe(2);
  });
});

describe('pwhl flags', () => {
  it('maps feed countries to flag codes', () => {
    expect(flagCode('United States')).toBe('USA');
    expect(flagCode('Czechia')).toBe('CZE');
    expect(flagCode('Atlantis')).toBeNull();
  });
});

describe('pwhl schedule', () => {
  const g = (away: string, home: string, iso: string | null, final = false) =>
    ({ id: away + home, date: (iso ?? '2026-12-27').slice(0, 10), startISO: iso, final, away, home, awayId: '', homeId: '', awayName: away, homeName: home, awayScore: 0, homeScore: 0 });
  const players = [{ name: 'Tejralová', team: 'SEA' }, { name: 'Hymlárová', team: 'MIN' }, { name: 'Křížová', team: 'NY' }];
  const now = new Date('2026-12-26T10:00:00Z');

  it('lists upcoming games with the players, derby when both sides have one', () => {
    const up = upcomingWith([
      g('MIN', 'SEA', '2026-12-27T19:00:00-05:00'),
      g('NY', 'BOS', '2026-12-27T16:00:00-05:00'),
      g('TOR', 'OTT', '2026-12-27T13:00:00-05:00'),          // no Czech
      g('MIN', 'SEA', '2026-12-20T19:00:00-05:00', true),    // played
      g('MIN', 'SEA', '2027-01-20T19:00:00-05:00'),          // too far
      g('MIN', 'NY', null),                                   // time not set
    ], players, now);
    expect(up.map(x => x.id)).toEqual(['NYBOS', 'MINSEA']);
    expect(up[1]).toMatchObject({ derby: true, awayPlayers: ['Hymlárová'], homePlayers: ['Tejralová'] });
    expect(up[0].derby).toBe(false);
  });
});

describe('pwhl feed parsing', () => {
  it('parses a skater, a game line, a game, standings and the season', () => {
    expect(parseSkater({ player_id: '62', name: 'Aneta Tejralová', team_code: 'SEA', team_name: 'Seattle Torrent', position: 'LD', birthcntry: 'Czechia', games_played: '5', goals: '1', assists: '3', points: '4', ice_time: '5580', team_id: '8', photo: 'https://assets.leaguestat.com/pwhl/60x60/62.jpg' }))
      .toMatchObject({ id: '62', isD: true, country: 'Czechia', pts: 4, toiSec: 5580, teamId: '8', photo: 'https://assets.leaguestat.com/pwhl/120x160/62.jpg' });
    expect(parseGameLine({ date_played: '2026-12-20', goals: '1', assists: '0', ice_time_minutes_seconds: '14:45', home: '1', home_team_code: 'SEA', visiting_team_code: 'VGS' }))
      .toEqual({ date: '2026-12-20', g: 1, a: 0, toiSec: 885, home: true, opp: 'VGS' });
    expect(parseGame({ game_id: '1', date_played: '2026-12-27', time_tbd: '1', GameDateISO8601: '2026-12-27T00:00:00-05:00', final: '0', visiting_team_code: 'NY', home_team_code: 'SJ' }).startISO).toBeNull();
    expect(parseStandings([{ name: 'Eastern Conference' }, { team_code: 'BOS', team_id: '1', name: 'Boston Fleet', games_played: '6', wins: '4', losses: '2', points: '11' }]))
      .toEqual([{ team: 'BOS', teamId: '1', name: 'Boston Fleet', gp: 6, w: 4, l: 2, pts: 11, conference: 'Eastern Conference' }]);
    const seasons = [
      { season_id: '11', career: '1', playoff: '0', start_date: '2026-12-04' },
      { season_id: '10', career: '0', playoff: '0', start_date: '2026-10-01' },
      { season_id: '8', career: '1', playoff: '0', start_date: '2025-11-21' },
    ];
    expect(currentSeasonId(seasons, '2026-12-26')).toBe('11');
    expect(currentSeasonId(seasons, '2026-11-01')).toBe('8');
  });
});
