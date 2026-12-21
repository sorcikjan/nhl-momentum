// Weekly "Hot & Cold" pages (/hot/week/<monday>), agreed 2026-12-08: one page a
// week, Monday to Sunday, with the skaters who heated up and went cold, the
// best and worst goalie and the best and worst teams. The only page cluster
// where Google already ranks us on page one is form ("hottest nhl teams right
// now"), so a fresh dated page each week feeds it.
//
// Numbers lead (points, goals, shots, save percentage); Heat only links out.
// Data comes from the NHL stats API, never our database: a finished week never
// changes, so each page is built once and cached.
import { slugify } from './urls';
import { canonicalStatsUrl, statsRows } from './nhl-stats-api';

export const FIRST_WEEK = '2026-10-05'; // first full week of 2026-27
const DAY = 86_400_000;
// The Monday pipeline is done by ~08:30 UTC; the week before goes live at 10:00.
const LIVE_HOUR_UTC = 10;
export const MIN_GAMES = 3;          // a week in the list needs 3 games
export const COLD_MIN_PPG = 0.9;     // "going cold" is for scorers only
const MIN_STARTS = 2;

// ─── Weeks ──────────────────────────────────────────────────────────────────

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const utc = (d: string) => Date.parse(`${d}T00:00:00Z`);

export const isMonday = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(utc(d)) && new Date(utc(d)).getUTCDay() === 1 && iso(utc(d)) === d;
export const weekEnd = (monday: string) => iso(utc(monday) + 6 * DAY);

// The newest finished week: its Sunday is over and the Monday after is past 10:00 UTC.
export function latestWeek(now = Date.now()): string {
  const shifted = now - LIVE_HOUR_UTC * 3_600_000;
  const day = new Date(shifted).getUTCDay(); // 0 Sun … 6 Sat
  const thisMonday = utc(iso(shifted)) - ((day + 6) % 7) * DAY;
  return iso(thisMonday - 7 * DAY);
}

// Every published week, newest first.
export function allWeeks(now = Date.now()): string[] {
  const out: string[] = [];
  for (let t = utc(latestWeek(now)); t >= utc(FIRST_WEEK); t -= 7 * DAY) out.push(iso(t));
  return out;
}

export const isPublishedWeek = (d: string, now = Date.now()) => isMonday(d) && d >= FIRST_WEEK && d <= latestWeek(now);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "Dec 1–7" or "Nov 30–Dec 6"
export function weekLabel(monday: string): string {
  const a = new Date(utc(monday)), b = new Date(utc(weekEnd(monday)));
  const am = MONTHS[a.getUTCMonth()], bm = MONTHS[b.getUTCMonth()];
  return am === bm ? `${am} ${a.getUTCDate()}–${b.getUTCDate()}` : `${am} ${a.getUTCDate()}–${bm} ${b.getUTCDate()}`;
}

export const seasonOf = (d: string) => {
  const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7));
  return m >= 8 ? `${y}${y + 1}` : `${y - 1}${y}`;
};

// ─── Shapes from the NHL stats API ──────────────────────────────────────────

export type SkaterRow = { playerId: number; skaterFullName: string; positionCode: string; teamAbbrevs: string; gamesPlayed: number; goals: number; assists: number; points: number; shots: number };
export type GoalieRow = { playerId: number; goalieFullName: string; teamAbbrevs: string; gamesStarted: number; wins: number; losses: number; otLosses: number; savePct: number | null; shotsAgainst: number };
export type TeamRow = { teamId: number; teamFullName: string; gamesPlayed: number; wins: number; losses: number; otLosses: number; goalsFor: number; goalsAgainst: number; pointPct: number };
export type TeamInfo = { abbrev: string; common: string };

// ─── The page ───────────────────────────────────────────────────────────────

export type WeekSkater = {
  id: number; name: string; href: string; team: string; pos: string;
  gp: number; goals: number; assists: number; points: number; shots: number;
  perGame: number; seasonPerGame: number; shotsPerGame: number; seasonShotsPerGame: number;
  note: string;
};
export type WeekGoalie = { id: number; name: string; href: string; team: string; starts: number; record: string; wins: number; losses: number; savePct: number; seasonSavePct: number | null };
export type WeekTeam = { id: number; name: string; common: string; abbrev: string; href: string; gp: number; record: string; gf: number; ga: number; perfect: boolean; winless: boolean };
export type WeekView = {
  monday: string; sunday: string; label: string;
  hot: WeekSkater[]; cold: WeekSkater[];
  bestGoalie: WeekGoalie | null; worstGoalie: WeekGoalie | null;
  bestTeams: WeekTeam[]; worstTeams: WeekTeam[];
  lede: string;
};

const r1 = (n: number) => Math.round(n * 10) / 10;
const lastTeam = (t: string) => t.split(',').map(s => s.trim()).filter(Boolean).pop() ?? '';
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const playerHref = (id: number, name: string) => `/players/${id}/${slugify(name)}`;

// One sentence with numbers, never adjectives: why this week stands out.
export function hotNote(s: Pick<WeekSkater, 'pos' | 'gp' | 'goals' | 'assists' | 'shots' | 'shotsPerGame' | 'seasonShotsPerGame'>): string {
  if (s.pos === 'D' && s.goals >= 3) return `${plural(s.goals, 'goal')} from the blue line`;
  if (s.shotsPerGame - s.seasonShotsPerGame >= 1) return `${r1(s.shotsPerGame).toFixed(1)} shots a game, up from ${r1(s.seasonShotsPerGame).toFixed(1)}`;
  if (s.assists >= 5 && s.assists >= 2 * s.goals) return `${plural(s.assists, 'assist')} in ${plural(s.gp, 'game')}`;
  return `${plural(s.goals, 'goal')} on ${plural(s.shots, 'shot')}`;
}

export function coldNote(s: Pick<WeekSkater, 'goals' | 'shots' | 'shotsPerGame' | 'seasonShotsPerGame'>): string {
  if (s.seasonShotsPerGame - s.shotsPerGame >= 0.7) return `${r1(s.shotsPerGame).toFixed(1)} shots a game, down from ${r1(s.seasonShotsPerGame).toFixed(1)}`;
  if (s.goals === 0) return `No goals on ${plural(s.shots, 'shot')}`;
  return `${plural(s.goals, 'goal')} on ${plural(s.shots, 'shot')}`;
}

const record = (w: number, l: number, otl: number) => `${w}–${l}–${otl}`;

export function buildWeek(monday: string, input: {
  weekSkaters: SkaterRow[]; seasonSkaters: SkaterRow[];
  weekGoalies: GoalieRow[]; seasonGoalies: GoalieRow[];
  weekTeams: TeamRow[]; teams: Record<string, TeamInfo>; // by full name
}, n = 5): WeekView {
  const season = new Map(input.seasonSkaters.map(s => [s.playerId, s]));
  const rows: WeekSkater[] = [];
  for (const w of input.weekSkaters) {
    const s = season.get(w.playerId);
    if (!s || w.gamesPlayed < MIN_GAMES || !s.gamesPlayed) continue;
    const row = {
      id: w.playerId, name: w.skaterFullName, href: playerHref(w.playerId, w.skaterFullName),
      team: lastTeam(w.teamAbbrevs || s.teamAbbrevs), pos: w.positionCode,
      gp: w.gamesPlayed, goals: w.goals, assists: w.assists, points: w.points, shots: w.shots,
      perGame: w.points / w.gamesPlayed, seasonPerGame: s.points / s.gamesPlayed,
      shotsPerGame: w.shots / w.gamesPlayed, seasonShotsPerGame: s.shots / s.gamesPlayed, note: '',
    };
    rows.push(row);
  }
  const hot = [...rows]
    .sort((a, b) => b.points - a.points || (b.perGame - b.seasonPerGame) - (a.perGame - a.seasonPerGame) || a.id - b.id)
    .slice(0, n).map(r => ({ ...r, note: hotNote(r) }));
  const hotIds = new Set(hot.map(r => r.id));
  const cold = rows
    .filter(r => r.seasonPerGame >= COLD_MIN_PPG && !hotIds.has(r.id) && r.perGame < r.seasonPerGame)
    .sort((a, b) => (a.perGame - a.seasonPerGame) - (b.perGame - b.seasonPerGame) || a.id - b.id)
    .slice(0, n).map(r => ({ ...r, note: coldNote(r) }));

  const gSeason = new Map(input.seasonGoalies.map(g => [g.playerId, g]));
  const goalies: WeekGoalie[] = input.weekGoalies
    .filter(g => g.gamesStarted >= MIN_STARTS && g.savePct != null && g.shotsAgainst > 0)
    .map(g => ({
      id: g.playerId, name: g.goalieFullName, href: playerHref(g.playerId, g.goalieFullName),
      team: lastTeam(g.teamAbbrevs || gSeason.get(g.playerId)?.teamAbbrevs || ''), starts: g.gamesStarted,
      record: record(g.wins, g.losses, g.otLosses), wins: g.wins, losses: g.losses,
      savePct: g.savePct as number, seasonSavePct: gSeason.get(g.playerId)?.savePct ?? null,
    }));
  const byPct = [...goalies].sort((a, b) => b.savePct - a.savePct || a.id - b.id);

  const pct = new Map(input.weekTeams.map(t => [t.teamId, t.pointPct]));
  const teams: WeekTeam[] = input.weekTeams.filter(t => t.gamesPlayed > 0).map(t => {
    const info = input.teams[t.teamFullName];
    return {
      id: t.teamId, name: t.teamFullName, common: info?.common ?? t.teamFullName, abbrev: info?.abbrev ?? '',
      href: `/teams/${t.teamId}/${slugify(t.teamFullName)}`, gp: t.gamesPlayed,
      record: record(t.wins, t.losses, t.otLosses), gf: t.goalsFor, ga: t.goalsAgainst,
      perfect: t.wins === t.gamesPlayed, winless: t.wins === 0,
    };
  });
  const gd = (t: WeekTeam) => t.gf - t.ga;
  const sorted = teams.sort((a, b) => (pct.get(b.id) ?? 0) - (pct.get(a.id) ?? 0) || gd(b) - gd(a) || b.gf - a.gf || a.id - b.id);
  const bestTeams = sorted.slice(0, 4);
  const worstTeams = [...sorted].reverse().slice(0, 3);

  return {
    monday, sunday: weekEnd(monday), label: weekLabel(monday),
    hot, cold,
    bestGoalie: byPct[0] ?? null,
    worstGoalie: byPct.length > 1 ? byPct[byPct.length - 1] : null,
    bestTeams, worstTeams,
    lede: lede(bestTeams[0], cold.slice(0, 3)),
  };
}

const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'];
const names = (xs: string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

export function lede(best: WeekTeam | undefined, cold: WeekSkater[]): string {
  const parts: string[] = [];
  if (best) {
    parts.push(best.perfect
      ? `The ${best.common} won all ${NUM[best.gp] ?? best.gp} of their games and scored ${best.gf} goals.`
      : `The ${best.common} had the best week, ${best.record} with ${best.gf} goals for and ${best.ga} against.`);
  }
  if (cold.length >= 2) {
    const pts = cold.reduce((t, c) => t + c.points, 0);
    parts.push(`${names(cold.map(c => c.name))} managed ${plural(pts, 'point')} between them.`);
  }
  return parts.join(' ');
}

// ─── Fetching ───────────────────────────────────────────────────────────────

const REST = 'https://api.nhle.com/stats/rest/en';
const WEEK_CACHE = 7 * 86_400; // a finished week never changes

async function restAll<T>(kind: 'skater' | 'goalie' | 'team', cayenne: string, sortKey: string): Promise<T[]> {
  const out: T[] = [];
  // Date ranges are summed over games: since Dec 2026 the API refuses them as
  // season rows (lib/nhl-stats-api.ts, canonicalStatsUrl). Summed team rows
  // come per franchise without teamId, so teams are read game by game and
  // added up here (sumTeamGames).
  const perGame = kind === 'team';
  const sort = encodeURIComponent(JSON.stringify(perGame
    ? [{ property: 'gameId', direction: 'ASC' }, { property: 'teamId', direction: 'ASC' }]
    : [{ property: sortKey, direction: 'DESC' }, { property: 'playerId', direction: 'ASC' }]));
  for (let start = 0; start < 3000; start += 100) {
    const url = `${REST}/${kind}/summary?isAggregate=${perGame ? 'false' : 'true'}&isGame=true&sort=${sort}&start=${start}&limit=100&cayenneExp=${encodeURIComponent(cayenne)}`;
    const res = await fetch(canonicalStatsUrl(url), { next: { revalidate: WEEK_CACHE }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`NHL stats ${res.status}: ${kind}`);
    const data = ((await res.json()) as { data?: T[] }).data ?? [];
    out.push(...data);
    if (data.length < 100) break;
  }
  return perGame ? (sumTeamGames(out as unknown as TeamGameRow[]) as unknown as T[]) : out;
}

// playerId → the season's team abbreviations ("TOR,MTL" after a trade).
async function seasonTeams(kind: 'skater' | 'goalie', season: string): Promise<Map<number, string>> {
  const rows = await statsRows<{ playerId: number; teamAbbrevs?: string }>(
    `${REST}/${kind}/summary?cayenneExp=${encodeURIComponent(`seasonId=${season} and gameTypeId=2`)}`, { revalidate: WEEK_CACHE });
  return new Map(rows.map(r => [r.playerId, r.teamAbbrevs ?? '']));
}

export type TeamGameRow = Omit<TeamRow, 'pointPct'> & { points: number };

// One row per team from its game rows; points % as the NHL counts it.
export function sumTeamGames(games: TeamGameRow[]): TeamRow[] {
  const m = new Map<number, TeamRow & { points: number }>();
  for (const g of games) {
    const t = m.get(g.teamId) ?? { teamId: g.teamId, teamFullName: g.teamFullName, gamesPlayed: 0, wins: 0, losses: 0, otLosses: 0, goalsFor: 0, goalsAgainst: 0, points: 0, pointPct: 0 };
    t.gamesPlayed += g.gamesPlayed; t.wins += g.wins; t.losses += g.losses; t.otLosses += g.otLosses;
    t.goalsFor += g.goalsFor; t.goalsAgainst += g.goalsAgainst; t.points += g.points;
    m.set(g.teamId, t);
  }
  return [...m.values()].map(({ points, ...t }) => ({ ...t, pointPct: t.gamesPlayed ? points / (2 * t.gamesPlayed) : 0 }));
}

// A player traded mid-week has one row per team: add them up.
function mergeSkaters(rows: SkaterRow[]): SkaterRow[] {
  const m = new Map<number, SkaterRow>();
  for (const r of rows) {
    const p = m.get(r.playerId);
    if (!p) { m.set(r.playerId, { ...r }); continue; }
    p.gamesPlayed += r.gamesPlayed; p.goals += r.goals; p.assists += r.assists; p.points += r.points; p.shots += r.shots;
    p.teamAbbrevs = `${p.teamAbbrevs},${r.teamAbbrevs}`;
  }
  return [...m.values()];
}

export async function fetchWeek(monday: string): Promise<WeekView> {
  const sunday = weekEnd(monday);
  const season = seasonOf(monday);
  const inWeek = `gameTypeId=2 and gameDate>="${monday}" and gameDate<="${sunday} 23:59:59"`;
  // Season numbers as they stood at the end of that week, so old pages never drift.
  // The API no longer takes a season and dates together: the season is the
  // regular-season games since 1 September of its first year.
  const toSunday = `gameTypeId=2 and gameDate>="${season.slice(0, 4)}-09-01" and gameDate<="${sunday} 23:59:59"`;
  const [ws0, ss0, wg0, sg0, wt, skaterTeams, goalieTeams, standings] = await Promise.all([
    restAll<SkaterRow>('skater', inWeek, 'points'),
    restAll<SkaterRow>('skater', toSunday, 'points'),
    restAll<GoalieRow>('goalie', inWeek, 'gamesStarted'),
    restAll<GoalieRow>('goalie', toSunday, 'gamesStarted'),
    restAll<TeamRow>('team', inWeek, 'points'),
    // Summed date-range rows carry no team: the season table supplies it.
    seasonTeams('skater', season),
    seasonTeams('goalie', season),
    fetch(`https://api-web.nhle.com/v1/standings/${sunday}`, { next: { revalidate: WEEK_CACHE }, signal: AbortSignal.timeout(10_000) })
      .then(r => (r.ok ? r.json() : { standings: [] })).catch(() => ({ standings: [] })),
  ]);
  const withTeam = <R extends { playerId: number; teamAbbrevs: string }>(rows: R[], m: Map<number, string>) =>
    rows.map(r => (r.teamAbbrevs ? r : { ...r, teamAbbrevs: m.get(r.playerId) ?? '' }));
  const [ws, ss, wg, sg] = [withTeam(ws0, skaterTeams), withTeam(ss0, skaterTeams), withTeam(wg0, goalieTeams), withTeam(sg0, goalieTeams)];
  const teams: Record<string, TeamInfo> = {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const t of (standings as { standings: any[] }).standings ?? []) {
    const full = t.teamName?.default;
    if (full) teams[full] = { abbrev: t.teamAbbrev?.default ?? '', common: t.teamCommonName?.default ?? full };
  }
  return buildWeek(monday, {
    weekSkaters: mergeSkaters(ws), seasonSkaters: mergeSkaters(ss),
    weekGoalies: wg, seasonGoalies: sg, weekTeams: wt, teams,
  });
}

export const mugshot = (id: number, team: string, monday: string) =>
  team ? `https://assets.nhle.com/mugs/nhl/${seasonOf(monday)}/${team}/${id}.png` : null;
