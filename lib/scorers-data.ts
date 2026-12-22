// Data for /goal-scorers, NHL API only (no database): tonight's games, every
// skater's season, shots each team allows, and who dressed in each team's last
// game (tonight's lineups are known only near puck drop, so the last game
// stands in: a scratched or injured player drops off, a returning one is missed).
import { canonicalStatsUrl, statsRows } from './nhl-stats-api';
import { buildScorers, type ScorersView, type SkaterSeason, type TeamDefense, type TonightGame } from './scorers';

const WEB = 'https://api-web.nhle.com/v1';
const REST = 'https://api.nhle.com/stats/rest/en';
const TTL = 3 * 3600;
const LOOKBACK_DAYS = 10; // a team's last game is rarely older than a week

export const etDate = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const shift = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
export const seasonOf = (d: string) => {
  const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7));
  return m >= 8 ? `${y}${y + 1}` : `${y - 1}${y}`;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

// The NHL API answers 429 when a build renders many pages at once (the
// 2026-12-22 deploy failed on a boxscore): wait and try again, a few times.
async function web(path: string, tries = 4): Promise<any> {
  for (let i = 0; ; i++) {
    const res = await fetch(`${WEB}${path}`, { next: { revalidate: TTL }, signal: AbortSignal.timeout(10_000) } as RequestInit);
    if (res.ok) return res.json();
    if (i + 1 >= tries || (res.status !== 429 && res.status < 500)) throw new Error(`NHL API ${res.status}: ${path}`);
    const after = Number(res.headers.get('retry-after'));
    await wait(after > 0 && after <= 10 ? after * 1000 : 1500 * 2 ** i);
  }
}

// A few at a time, not every boxscore at once.
async function inBatches<T>(items: T[], size: number, fn: (x: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

async function tonightGames(date: string): Promise<TonightGame[]> {
  const d = await web(`/schedule/${date}`);
  const day = (d.gameWeek ?? []).find((w: any) => w.date === date);
  return (day?.games ?? [])
    .filter((g: any) => g.gameType === 2)
    .map((g: any) => ({ id: g.id, start: g.startTimeUTC, away: g.awayTeam.abbrev, home: g.homeTeam.abbrev }));
}

// team → skater ids from its most recent finished game before `date`.
async function lastLineups(date: string, teams: Set<string>): Promise<Record<string, number[]>> {
  const lastGame = new Map<string, number>();
  for (let i = 1; i <= LOOKBACK_DAYS && lastGame.size < teams.size; i++) {
    const s = await web(`/score/${shift(date, -i)}`).catch(() => ({ games: [] }));
    for (const g of s.games ?? []) {
      if (g.gameType !== 2 || !['OFF', 'FINAL'].includes(g.gameState)) continue;
      for (const t of [g.awayTeam.abbrev, g.homeTeam.abbrev]) if (teams.has(t) && !lastGame.has(t)) lastGame.set(t, g.id);
    }
  }
  const out: Record<string, number[]> = {};
  await inBatches([...new Set(lastGame.values())], 4, async id => {
    const b = await web(`/gamecenter/${id}/boxscore`);
    for (const side of ['awayTeam', 'homeTeam'] as const) {
      const abbrev = b[side]?.abbrev as string;
      if (!teams.has(abbrev) || lastGame.get(abbrev) !== id) continue;
      const p = b.playerByGameStats?.[side] ?? {};
      out[abbrev] = [...(p.forwards ?? []), ...(p.defense ?? [])].map((x: any) => x.playerId);
    }
  });
  return out;
}

async function seasonSkaters(season: string): Promise<SkaterSeason[]> {
  const rows = await statsRows<any>(`${REST}/skater/summary?cayenneExp=${encodeURIComponent(`gameTypeId=2 and seasonId=${season}`)}`, { revalidate: TTL });
  if (!rows.length) throw new Error('NHL stats: no skater table');
  // A traded player can come back as one row per team: add them up.
  const m = new Map<number, SkaterSeason>();
  for (const r of rows) {
    const p = m.get(r.playerId);
    if (p) { p.gp += r.gamesPlayed; p.goals += r.goals; p.shots += r.shots; continue; }
    m.set(r.playerId, { id: r.playerId, name: r.skaterFullName, pos: r.positionCode, gp: r.gamesPlayed, goals: r.goals, shots: r.shots });
  }
  return [...m.values()];
}

async function teamDefense(season: string, date: string): Promise<Record<string, TeamDefense>> {
  const url = canonicalStatsUrl(`${REST}/team/summary?isAggregate=false&isGame=false&start=0&limit=50&cayenneExp=${encodeURIComponent(`gameTypeId=2 and seasonId=${season}`)}`);
  const [teams, standings] = await Promise.all([
    fetch(url, { next: { revalidate: TTL }, signal: AbortSignal.timeout(10_000) } as RequestInit).then(r => (r.ok ? r.json() : { data: [] })),
    web(`/standings/${date}`).catch(() => ({ standings: [] })),
  ]);
  const abbrev = new Map<string, string>();
  for (const t of standings.standings ?? []) if (t.teamName?.default) abbrev.set(t.teamName.default, t.teamAbbrev?.default);
  const out: Record<string, TeamDefense> = {};
  for (const t of teams.data ?? []) {
    const a = abbrev.get(t.teamFullName);
    if (a && t.gamesPlayed) out[a] = { gp: t.gamesPlayed, shotsAgainstPerGame: t.shotsAgainstPerGame };
  }
  return out;
}

// Tonight in New York. An API failure throws, so ISR keeps the last good page.
// perGame: picks kept per game (the page shows 5; the nightly record keeps all).
export async function fetchScorers(date = etDate(), perGame = 5): Promise<ScorersView> {
  const games = await tonightGames(date);
  if (!games.length) return { date, games: [], top: [] };
  const season = seasonOf(date);
  const teams = new Set(games.flatMap(g => [g.away, g.home]));
  const [skaters, lineups, defense] = await Promise.all([seasonSkaters(season), lastLineups(date, teams), teamDefense(season, date)]);
  return buildScorers({ date, games, season: skaters, lineups, defense }, perGame);
}

export const mugshot = (id: number, team: string, date: string) => `https://assets.nhle.com/mugs/nhl/${seasonOf(date)}/${team}/${id}.png`;
