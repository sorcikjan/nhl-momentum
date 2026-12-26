// PWHL (Professional Women's Hockey League) data for the pilot pages
// /pwhl and /cesky-v-pwhl. Source: the HockeyTech feed behind thepwhl.com.
// It is public but undocumented and unlicensed: show few numbers, name the
// source, keep requests low (every answer is cached for an hour), and never
// store it in our database. Pure helpers first (tested), fetchers last.

const FEED = 'https://lscluster.hockeytech.com/feed/index.php';
const KEY = '694cfeed58c932ee'; // the public key thepwhl.com's own pages use
export const PWHL_SOURCE = 'PWHL (HockeyTech)';
const REVALIDATE = 3600;
// Players whose last five games we read. Early in the season last five ≈
// season, so the season's top scorers plus every Czech cover the hot list.
const CANDIDATES = 60;
export const MIN_GAMES = 4; // fewer games and minutes per point is noise
const CZECH = new Set(['Czechia', 'Czech Republic']);

export type Skater = {
  id: string; name: string; team: string; teamId: string; teamName: string; pos: string; isD: boolean; photo: string | null;
  country: string; gp: number; g: number; a: number; pts: number; toiSec: number;
};
export type GameLine = { date: string; g: number; a: number; toiSec: number; opp: string; home: boolean };
export type FormRow = {
  id: string; name: string; team: string; teamId: string; isD: boolean; photo: string | null; country: string;
  gp: number; g: number; a: number; pts: number;
  minPerPoint: number | null; // ice-time minutes per point, last five games
  series: number[];          // points in each of the last five games, oldest first
  last: string | null;       // date of the last game played
};
export type Game = {
  id: string; date: string; startISO: string | null; final: boolean;
  away: string; home: string; awayId: string; homeId: string; awayName: string; homeName: string; awayScore: number; homeScore: number;
};
export type StandingRow = { team: string; teamId: string; name: string; gp: number; w: number; l: number; pts: number; conference: string };

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

// "19:55" → 1195 seconds.
export function parseToi(t: string | undefined | null): number {
  const m = /^(\d+):(\d{2})$/.exec((t ?? '').trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}

export const isDefense = (pos: string) => pos === 'LD' || pos === 'RD' || pos === 'D';

// Minutes on ice per point, one decimal; null without points or ice time.
export function minutesPerPoint(toiSec: number, pts: number): number | null {
  if (pts <= 0 || toiSec <= 0) return null;
  return Math.round(toiSec / 60 / pts * 10) / 10;
}

// League rate over every skater with ice time: total minutes / total points.
export function leagueMinPerPoint(skaters: Pick<Skater, 'toiSec' | 'pts'>[]): number | null {
  const s = skaters.filter(x => x.toiSec > 0);
  return minutesPerPoint(s.reduce((a, x) => a + x.toiSec, 0), s.reduce((a, x) => a + x.pts, 0));
}

// A skater's last five games (logs in any order) into one form row.
export function lastFive(s: Pick<Skater, 'id' | 'name' | 'team' | 'teamId' | 'isD' | 'photo' | 'country'>, games: GameLine[]): FormRow {
  const five = [...games].sort((x, y) => x.date.localeCompare(y.date)).slice(-5);
  const g = five.reduce((a, x) => a + x.g, 0);
  const a = five.reduce((acc, x) => acc + x.a, 0);
  const toi = five.reduce((acc, x) => acc + x.toiSec, 0);
  return {
    id: s.id, name: s.name, team: s.team, teamId: s.teamId, isD: s.isD, photo: s.photo, country: s.country,
    gp: five.length, g, a, pts: g + a,
    minPerPoint: minutesPerPoint(toi, g + a),
    series: five.map(x => x.g + x.a),
    last: five.at(-1)?.date ?? null,
  };
}

// Fewest minutes per point first; pointless rows last, by games played.
export function byForm(a: FormRow, b: FormRow): number {
  if (a.minPerPoint == null || b.minPerPoint == null) {
    if (a.minPerPoint != null) return -1;
    if (b.minPerPoint != null) return 1;
    return b.gp - a.gp || a.name.localeCompare(b.name);
  }
  return a.minPerPoint - b.minPerPoint || b.pts - a.pts;
}

// Birth country (as the feed spells it) → our flag code (components/nation/Flag).
const FLAGS: Record<string, string> = {
  Canada: 'CAN', 'United States': 'USA', Czechia: 'CZE', 'Czech Republic': 'CZE', Sweden: 'SWE', Finland: 'FIN',
  Russia: 'RUS', Switzerland: 'CHE', Germany: 'DEU', Italy: 'ITA', Austria: 'AUT', Japan: 'JPN', Denmark: 'DNK',
  Norway: 'NOR', Hungary: 'HUN', Slovakia: 'SVK', Latvia: 'LVA',
};
export const flagCode = (country: string) => FLAGS[country] ?? null;

export const isCzech = (s: Pick<Skater, 'country'>) => CZECH.has(s.country);

// Countries by number of players, most first: [country, count, rank].
export function countryRanks(skaters: Pick<Skater, 'country'>[]): { country: string; count: number; rank: number }[] {
  const counts = new Map<string, number>();
  for (const s of skaters) if (s.country) counts.set(s.country, (counts.get(s.country) ?? 0) + 1);
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);
  return sorted.map(([country, count]) => ({ country, count, rank: 1 + sorted.filter(([, c]) => c > count).length }));
}

export type Upcoming = Game & { awayPlayers: string[]; homePlayers: string[]; derby: boolean };
// Games not yet played within `days`, with the given players on either side.
export function upcomingWith(games: Game[], players: Pick<Skater, 'name' | 'team'>[], now: Date, days = 7): Upcoming[] {
  const until = now.getTime() + days * 86400_000;
  const on = (team: string) => players.filter(p => p.team === team).map(p => p.name);
  return games
    .filter(g => !g.final && g.startISO && Date.parse(g.startISO) > now.getTime() - 3 * 3600_000 && Date.parse(g.startISO) <= until)
    .map(g => ({ ...g, awayPlayers: on(g.away), homePlayers: on(g.home) }))
    .filter(g => g.awayPlayers.length + g.homePlayers.length > 0)
    .map(g => ({ ...g, derby: g.awayPlayers.length > 0 && g.homePlayers.length > 0 }))
    .sort((a, b) => (a.startISO ?? '').localeCompare(b.startISO ?? ''));
}

// --- feed parsing -----------------------------------------------------------

// The feed links 60×60 photos; the same image exists at 120×160 (sharper on
// phones). Team logos by team id, 50×50.
const ASSETS = 'https://assets.leaguestat.com/pwhl';
export function largePhoto(url: string): string | null {
  return /\/pwhl\/60x60\/\d+\.jpg$/.test(url) ? url.replace('/60x60/', '/120x160/') : url || null;
}
export const teamLogo = (teamId: string) => (teamId ? `${ASSETS}/logos/50x50/${teamId}.png` : null);

type Raw = Record<string, unknown>;
const str = (v: unknown) => (v == null ? '' : String(v));

export function parseSkater(r: Raw): Skater {
  return {
    id: str(r.player_id), name: str(r.name), team: str(r.team_code), teamId: str(r.team_id), teamName: str(r.team_name),
    pos: str(r.position), isD: isDefense(str(r.position)), country: str(r.birthcntry), photo: largePhoto(str(r.photo)),
    gp: num(r.games_played), g: num(r.goals), a: num(r.assists), pts: num(r.points), toiSec: num(r.ice_time),
  };
}

export function parseGameLine(r: Raw): GameLine {
  const home = str(r.home) === '1';
  return {
    date: str(r.date_played), g: num(r.goals), a: num(r.assists), toiSec: parseToi(str(r.ice_time_minutes_seconds)),
    home, opp: home ? str(r.visiting_team_code) : str(r.home_team_code),
  };
}

export function parseGame(r: Raw): Game {
  const tbd = str(r.time_tbd) === '1';
  return {
    id: str(r.game_id || r.id), date: str(r.date_played), startISO: tbd ? null : str(r.GameDateISO8601) || null,
    final: str(r.final) === '1',
    away: str(r.visiting_team_code), home: str(r.home_team_code), awayId: str(r.visiting_team), homeId: str(r.home_team),
    awayName: str(r.visiting_team_name), homeName: str(r.home_team_name),
    awayScore: num(r.visiting_goal_count), homeScore: num(r.home_goal_count),
  };
}

// Standings come as one list with conference header rows between teams.
export function parseStandings(rows: Raw[]): StandingRow[] {
  let conference = '';
  const out: StandingRow[] = [];
  for (const r of rows) {
    if (!r.team_code) { conference = str(r.name); continue; }
    out.push({ team: str(r.team_code), teamId: str(r.team_id), name: str(r.name), gp: num(r.games_played), w: num(r.wins), l: num(r.losses), pts: num(r.points), conference });
  }
  return out;
}

// The current regular season: the latest one that has started.
export function currentSeasonId(seasons: Raw[], today: string): string | null {
  const regular = seasons.filter(s => str(s.career) === '1' && str(s.playoff) === '0' && str(s.start_date) <= today);
  regular.sort((a, b) => str(b.start_date).localeCompare(str(a.start_date)));
  return regular[0] ? str(regular[0].season_id) : null;
}

// --- fetchers ---------------------------------------------------------------

async function feed(params: Record<string, string | number>): Promise<Raw> {
  const q = new URLSearchParams({ feed: 'modulekit', key: KEY, client_code: 'pwhl', fmt: 'json', ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) });
  const res = await fetch(`${FEED}?${q}`, { next: { revalidate: REVALIDATE }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`PWHL feed ${params.view}: ${res.status}`);
  const body = await res.json() as { SiteKit?: Raw };
  if (!body.SiteKit) throw new Error(`PWHL feed ${params.view}: unexpected shape`);
  return body.SiteKit;
}
const list = (kit: Raw, key: string) => (Array.isArray(kit[key]) ? kit[key] as Raw[] : []);

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}

export type PwhlData = {
  season: string; skaters: Skater[]; form: FormRow[]; leagueMpp: number | null;
  games: Game[]; standings: StandingRow[]; asOf: string | null; partial: boolean;
};

export async function fetchPwhl(now = new Date()): Promise<PwhlData> {
  const today = now.toISOString().slice(0, 10);
  const season = currentSeasonId(list(await feed({ view: 'seasons' }), 'Seasons'), today);
  if (!season) throw new Error('PWHL: no current season');
  const [scorers, schedule, standings] = await Promise.all([
    feed({ view: 'statviewtype', type: 'topscorers', season_id: season, first: 0, limit: 500 }),
    feed({ view: 'schedule', season_id: season }),
    feed({ view: 'statviewtype', stat: 'conference', type: 'standings', season_id: season }),
  ]);
  const skaters = list(scorers, 'Statviewtype').map(parseSkater).filter(s => s.id && s.gp > 0);
  const top = [...skaters].sort((a, b) => b.pts - a.pts).slice(0, CANDIDATES);
  const candidates = [...new Map([...top, ...skaters.filter(isCzech)].map(s => [s.id, s])).values()];
  let partial = false;
  const form = (await mapLimit(candidates, 6, async s => {
    try {
      const kit = await feed({ view: 'player', category: 'gamebygame', player_id: s.id, season_id: season });
      const games = ((kit.Player as Raw | undefined)?.games as Raw[] | undefined ?? []).map(parseGameLine);
      return lastFive(s, games);
    } catch { partial = true; return null; }
  })).filter((r): r is FormRow => r != null);
  const games = list(schedule, 'Schedule').map(parseGame);
  const asOf = games.filter(g => g.final).map(g => g.date).sort().at(-1) ?? null;
  return {
    season, skaters, form: form.sort(byForm), leagueMpp: leagueMinPerPoint(skaters),
    games, standings: parseStandings(list(standings, 'Statviewtype')), asOf, partial,
  };
}
