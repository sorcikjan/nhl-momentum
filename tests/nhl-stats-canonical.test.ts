import { describe, expect, it } from 'vitest';
import { canonicalStatsUrl } from '@/lib/nhl-stats-api';

const R = 'https://api.nhle.com/stats/rest/en';
const params = (u: string) => Object.fromEntries(new URL(u).searchParams);

describe('canonicalStatsUrl', () => {
  it('turns a season equality into a range and adds the required params', () => {
    const p = params(canonicalStatsUrl(`${R}/goalie/summary?cayenneExp=seasonId=20262027%20and%20gameTypeId=2&limit=100&start=200`));
    expect(p.cayenneExp).toBe('gameTypeId=2 and seasonId<=20262027 and seasonId>=20262027');
    expect(p).toMatchObject({ isAggregate: 'false', isGame: 'false', start: '200', limit: '100' });
    expect(JSON.parse(p.sort)).toEqual([{ property: 'playerId', direction: 'ASC' }]);
  });

  it('closes an open date range at the end of today and sorts the clauses', () => {
    const today = new Date().toISOString().slice(0, 10);
    const p = params(canonicalStatsUrl(`${R}/goalie/summary?isAggregate=false&isGame=true&cayenneExp=gameDate%3E=%222026-11-21%22%20and%20gameTypeId=2`));
    expect(p.cayenneExp).toBe(`gameDate<="${today} 23:59:59" and gameDate>="2026-11-21" and gameTypeId=2`);
    expect(JSON.parse(p.sort)).toEqual([{ property: 'playerId', direction: 'ASC' }, { property: 'gameId', direction: 'ASC' }]);
  });

  it('never sorts summed rows by gameId', () => {
    const p = params(canonicalStatsUrl(`${R}/skater/timeonice?isAggregate=true&isGame=true&sort=playerId&cayenneExp=${encodeURIComponent('gameDate>="2026-11-30" and gameDate<="2026-12-21" and gameTypeId=2')}`));
    expect(JSON.parse(p.sort)).toEqual([{ property: 'playerId', direction: 'ASC' }]);
  });

  it('gives a plain upper date its end-of-day time', () => {
    const p = params(canonicalStatsUrl(`${R}/skater/timeonice?isAggregate=false&isGame=true&cayenneExp=${encodeURIComponent('gameTypeId=2 and gameDate>="2026-11-24" and gameDate<="2026-12-01"')}`));
    expect(p.cayenneExp).toBe('gameDate<="2026-12-01 23:59:59" and gameDate>="2026-11-24" and gameTypeId=2');
  });

  it('adds the id tiebreak to a sort, teamId for team reports', () => {
    const p = params(canonicalStatsUrl(`${R}/team/summary?sort=${encodeURIComponent(JSON.stringify([{ property: 'gameId', direction: 'DESC' }]))}&cayenneExp=seasonId=20262027`));
    expect(JSON.parse(p.sort)).toEqual([{ property: 'gameId', direction: 'DESC' }, { property: 'teamId', direction: 'ASC' }]);
    const q = params(canonicalStatsUrl(`${R}/skater/summary?sort=playerId&cayenneExp=seasonId=20262027`));
    expect(JSON.parse(q.sort)).toEqual([{ property: 'playerId', direction: 'ASC' }]);
  });

  it('caps limit at 100 and keeps factCayenneExp', () => {
    const p = params(canonicalStatsUrl(`${R}/skater/summary?limit=-1&factCayenneExp=gamesPlayed%3E=1&cayenneExp=seasonId=20262027`));
    expect(p.limit).toBe('100');
    expect(p.factCayenneExp).toBe('gamesPlayed>=1');
  });

  it('leaves URLs without a cayenneExp alone', () => {
    expect(canonicalStatsUrl(`${R}/team`)).toBe(`${R}/team`);
    expect(canonicalStatsUrl(`${R}/shiftcharts?cayenneExp=gameId=2026020582`)).toBe(`${R}/shiftcharts?cayenneExp=gameId=2026020582`);
  });
});
