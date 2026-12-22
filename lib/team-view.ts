// The team page (docs/superpowers/specs/2026-11-27-team-page-v2-design.md):
// everything it shows, shaped from the NHL API and the saved rankings — no
// database reads of its own. The derivations are pure functions below the
// loader, so they can be tested on fixtures.
import { externalCache } from '@/lib/cache-policy';
import { statsRows } from '@/lib/nhl-stats-api';
import { currentSeason, getGameBoxscore, getStandings, getTeamRoster, getTeamScheduleNow, getTeamSeasonStats } from '@/lib/nhl-api';
import { fetchRankings } from '@/lib/data';
import { NATIONS } from '@/lib/nations';
import { gameUrl, playerUrl, teamUrl } from '@/lib/urls';

/* eslint-disable @typescript-eslint/no-explicit-any */

export type DivRow = { place: number; abbrev: string; name: string; href: string | null; gp: number; record: string; gd: number; pts: number; me: boolean };
export type RaceLine = { abbrev: string; points: number[]; me: boolean; rival: boolean };
export type ResultTile = { score: string; result: 'W' | 'L' | 'O'; opp: string; home: boolean; href: string; date: string; ot: string | null };
export type Ladder = { label: string; values: number[]; myIndex: number; rank: number; avg: number; format: 'dec' | 'pct' };
export type Leader = { label: string; value: string; name: string; last: string; note: string; photo: string | null; href: string };
export type HotRow = { name: string; heat: number; place: number; photo: string | null; href: string };
export type OutRow = { name: string; href: string; note: string; long: boolean };
export type GameRow = { date: string; opp: string; home: boolean; href: string; result?: ResultTile };
export type SkaterLine = { number: number | null; name: string; href: string; pos: string; gp: number; g: number; a: number; p: number; heat: number | null };
export type GoalieLine = { name: string; href: string; gp: number; w: number; sv: number | null; gaa: number | null };
export type NationGroup = { code: string; flag: string; path: string; names: string[] };

export type TeamView = {
  id: number; abbrev: string; name: string; place: string; common: string;
  division: string; conference: string; season: string; updated: string; updatedIso: string;
  tiles: { value: string; sub: string; tone?: 'up' | 'down' }[];
  verdict: string;
  standings: DivRow[]; confPlace: number | null; leaguePlace: number | null;
  race: RaceLine[];
  form: { tiles: ResultTile[]; record: string; goals: string; home: string; road: string };
  power: { rank: number; of: number } | null;
  ladders: Ladder[];
  leaders: Leader[];
  hot: HotRow[];
  out: OutRow[];
  next: { label: string; when: string; href: string; tonight: boolean } | null;
  nations: NationGroup[];
  faq: { q: string; a: string }[];
  schedule: { next: GameRow[]; results: GameRow[] };
  skaters: SkaterLine[]; goalies: GoalieLine[];
};

// ─── Small helpers ───────────────────────────────────────────────────────────

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
export const record = (w: number, l: number, ot: number) => `${w}–${l}–${ot}`;
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const word = (n: number) => WORDS[n] ?? String(n);
const etDate = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const dayLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const FLAGS: Record<string, string> = { CZE: '🇨🇿', SVK: '🇸🇰', SWE: '🇸🇪', FIN: '🇫🇮', DEU: '🇩🇪', CHE: '🇨🇭', LVA: '🇱🇻', DNK: '🇩🇰' };

// ─── Standings ───────────────────────────────────────────────────────────────

export function divisionRows(standings: any[], abbrev: string, hrefOf: (abbrev: string) => string | null): DivRow[] {
  const me = standings.find(t => t.teamAbbrev?.default === abbrev);
  if (!me) return [];
  return standings
    .filter(t => t.divisionName === me.divisionName)
    .sort((a, b) => (a.divisionSequence ?? 99) - (b.divisionSequence ?? 99))
    .map((t, i) => ({
      place: i + 1, abbrev: t.teamAbbrev.default, name: t.teamCommonName?.default ?? t.teamName?.default ?? t.teamAbbrev.default,
      href: hrefOf(t.teamAbbrev.default), gp: t.gamesPlayed ?? 0, record: `${t.wins}-${t.losses}-${t.otLosses}`,
      gd: t.goalDifferential ?? 0, pts: t.points ?? 0, me: t.teamAbbrev.default === abbrev,
    }));
}

// ─── Games ───────────────────────────────────────────────────────────────────

const finished = (g: any) => g.gameType === 2 && (g.gameState === 'OFF' || g.gameState === 'FINAL');

export function resultOf(g: any, abbrev: string): ResultTile {
  const home = g.homeTeam?.abbrev === abbrev;
  const us = home ? g.homeTeam : g.awayTeam, them = home ? g.awayTeam : g.homeTeam;
  const ot = ['OT', 'SO'].includes(g.gameOutcome?.lastPeriodType) ? g.gameOutcome.lastPeriodType as string : null;
  const result = us.score > them.score ? 'W' : ot ? 'O' : 'L';
  return { score: `${us.score}–${them.score}`, result, opp: them.abbrev, home, href: gameUrl(g.id, g.awayTeam.abbrev, g.homeTeam.abbrev, g.gameDate), date: g.gameDate, ot };
}

// Points after each regular-season game: 2 a win, 1 an overtime/shootout loss.
export function pointsAfterEachGame(games: any[], abbrev: string): number[] {
  const out = [0];
  for (const g of games.filter(finished)) {
    const r = resultOf(g, abbrev);
    out.push(out[out.length - 1] + (r.result === 'W' ? 2 : r.result === 'O' ? 1 : 0));
  }
  return out;
}

export function raceLines(byTeam: Record<string, number[]>, rows: DivRow[]): RaceLine[] {
  const me = rows.find(r => r.me);
  // The nearest rival: the team just above, or just below for the leader.
  const rival = me ? rows[me.place === 1 ? 1 : me.place - 2]?.abbrev : undefined;
  return rows.filter(r => byTeam[r.abbrev]?.length).map(r => ({ abbrev: r.abbrev, points: byTeam[r.abbrev], me: r.me, rival: r.abbrev === rival }));
}

// "without a win in their last four games" / "on a five-game winning streak" / null
export function runOf(results: ResultTile[]): string | null {
  const recent = [...results].reverse(); // newest first
  let wins = 0; while (wins < recent.length && recent[wins].result === 'W') wins++;
  if (wins >= 3) return `on a ${word(wins)}-game winning streak`;
  let winless = 0; while (winless < recent.length && recent[winless].result !== 'W') winless++;
  if (winless >= 3) return `without a win in their last ${word(winless)} games`;
  return null;
}

// ─── The sentence ────────────────────────────────────────────────────────────

export function verdictOf(rows: DivRow[], division: string, results: ResultTile[], last10: string): string {
  const me = rows.find(r => r.me);
  if (!me || me.gp === 0) return `The ${division} season hasn't started yet.`;
  const place = `${ordinal(me.place)} in the ${division}`;
  let gap: string;
  if (me.place === 1) {
    const next = rows[1];
    const d = next ? me.pts - next.pts : 0;
    gap = !next ? '' : d > 0 ? `, ${d} point${d === 1 ? '' : 's'} clear of ${next.name}` : `, level on points with ${next.name}`;
  } else {
    const lead = rows[0];
    const d = lead.pts - me.pts, inHand = lead.gp - me.gp;
    gap = `, ${d === 0 ? 'level with' : `${d} point${d === 1 ? '' : 's'} behind`} ${lead.name}${inHand > 0 ? ` with ${word(inHand)} game${inHand === 1 ? '' : 's'} in hand` : ''}`;
  }
  const run = runOf(results);
  const tail = run ? (run.startsWith('without') ? ` — but ${run}` : `, and ${run}`) : ` — ${last10} in their last ten`;
  return `${place}${gap}${tail}.`;
}

// ─── League comparison ───────────────────────────────────────────────────────

export function ladderOf(rows: any[], teamId: number, key: string, label: string, higherIsBetter: boolean, format: Ladder['format']): Ladder | null {
  const valid = rows.filter(r => typeof r[key] === 'number');
  const sorted = [...valid].sort((a, b) => (higherIsBetter ? b[key] - a[key] : a[key] - b[key]));
  const myIndex = sorted.findIndex(r => r.teamId === teamId);
  if (myIndex < 0) return null;
  const values = sorted.map(r => r[key] as number);
  const mine = values[myIndex];
  const rank = 1 + values.filter(v => (higherIsBetter ? v > mine : v < mine)).length;
  return { label, values, myIndex, rank, avg: values.reduce((s, v) => s + v, 0) / values.length, format };
}

// ─── Players ─────────────────────────────────────────────────────────────────

const fullName = (p: any) => `${p.firstName?.default ?? ''} ${p.lastName?.default ?? ''}`.trim();
const urlOf = (p: any) => playerUrl(p.playerId ?? p.id, p.firstName?.default ?? '', p.lastName?.default ?? '');

export function leadersOf(skaters: any[], goalies: any[]): Leader[] {
  const out: Leader[] = [];
  const top = (key: string) => [...skaters].sort((a, b) => (b[key] ?? 0) - (a[key] ?? 0) || (b.points ?? 0) - (a.points ?? 0))[0];
  const p = top('points'), g = top('goals'), a = top('assists');
  if (p && p.points > 0) out.push({ label: 'POINTS', value: String(p.points), name: fullName(p), last: p.lastName.default, note: `${p.goals} G · ${p.assists} A`, photo: p.headshot ?? null, href: urlOf(p) });
  if (g && g.goals > 0) out.push({ label: 'GOALS', value: String(g.goals), name: fullName(g), last: g.lastName.default, note: `in ${g.gamesPlayed} games`, photo: g.headshot ?? null, href: urlOf(g) });
  if (a && a.assists > 0) out.push({ label: 'ASSISTS', value: String(a.assists), name: fullName(a), last: a.lastName.default, note: `in ${a.gamesPlayed} games`, photo: a.headshot ?? null, href: urlOf(a) });
  const w = [...goalies].sort((x, y) => (y.wins ?? 0) - (x.wins ?? 0) || (y.gamesPlayed ?? 0) - (x.gamesPlayed ?? 0))[0];
  if (w && w.gamesPlayed > 0) out.push({ label: 'WINS', value: String(w.wins ?? 0), name: fullName(w), last: w.lastName.default, note: w.savePercentage != null ? `${w.savePercentage.toFixed(3).replace(/^0/, '')} SV%` : '', photo: w.headshot ?? null, href: urlOf(w) });
  return out;
}

export function hotOf(skaters: any[], heatByPlayer: Record<number, number>): HotRow[] {
  return skaters
    .filter(p => heatByPlayer[p.playerId] != null)
    .sort((a, b) => heatByPlayer[b.playerId] - heatByPlayer[a.playerId])
    .slice(0, 3)
    .map((p, i) => ({ name: fullName(p), heat: heatByPlayer[p.playerId], place: i + 1, photo: p.headshot ?? null, href: urlOf(p) }));
}

// Roster players missing from the team's latest games, newest first. The NHL
// API gives no injury reasons, so we say only what the box scores show.
export function outOfLineup(roster: any[], played: Set<number>[], gpById: Map<number, number>): OutRow[] {
  if (!played.length) return [];
  const rows: (OutRow & { missed: number })[] = [];
  for (const p of roster) {
    let missed = 0; while (missed < played.length && !played[missed].has(p.id)) missed++;
    if (missed === 0) continue;
    // Without the season table (NHL club-stats failed) we can't tell who has
    // no games, so say only what the box scores show (bug 22 Dec 2026:
    // Demidov and Kreider "no games this season" on the Canadiens page).
    const none = gpById.size > 0 && (gpById.get(p.id) ?? 0) === 0;
    rows.push({
      name: fullName(p), href: urlOf(p), missed: none ? 99 : missed, long: none || missed >= played.length,
      note: none ? 'no games this season' : missed >= played.length ? `missed ${played.length}+ games` : `missed ${missed} game${missed === 1 ? '' : 's'}`,
    });
  }
  return rows.sort((a, b) => a.missed - b.missed || a.name.localeCompare(b.name)).map(r => ({ name: r.name, href: r.href, note: r.note, long: r.long }));
}

export function nationGroups(roster: any[]): NationGroup[] {
  const groups: NationGroup[] = [];
  for (const n of Object.values(NATIONS)) {
    const names = roster.filter(p => p.birthCountry === n.code).map(p => p.lastName?.default ?? '').filter(Boolean);
    if (names.length) groups.push({ code: n.code, flag: FLAGS[n.code] ?? '', path: n.path, names });
  }
  return groups;
}

export function homeRoad(t: any) {
  return { home: record(t.homeWins ?? 0, t.homeLosses ?? 0, t.homeOtLosses ?? 0), road: record(t.roadWins ?? 0, t.roadLosses ?? 0, t.roadOtLosses ?? 0) };
}

export function faqOf(v: { common: string; division: string; conference: string; updated: string; tiles: TeamView['tiles']; confPlace: number | null; leaguePlace: number | null; me: DivRow | undefined; form: TeamView['form']; leaders: Leader[]; next: TeamView['next'] }): { q: string; a: string }[] {
  const out: { q: string; a: string }[] = [];
  const conf = v.conference.replace(/ern$/, '') || v.conference;
  if (v.me && v.me.gp > 0) {
    out.push({ q: `Where are the ${v.common} in the standings?`, a: `${ordinal(v.me.place)} in the ${v.division}${v.confPlace ? `, ${ordinal(v.confPlace)} in the ${conf}` : ''}${v.leaguePlace ? ` and ${ordinal(v.leaguePlace)} in the NHL` : ''} with ${v.me.pts} points (${v.updated}).` });
    const rec = v.tiles.find(t => t.sub === 'record')?.value;
    if (rec) out.push({ q: `What is the ${v.common}' record?`, a: `${rec} after ${v.me.gp} games: ${v.form.home} at home, ${v.form.road} on the road.` });
  }
  const p = v.leaders.find(l => l.label === 'POINTS');
  if (p) out.push({ q: `Who leads the ${v.common} in scoring?`, a: `${p.name}, ${p.value} points (${p.note.replace(' G · ', ' goals, ').replace(' A', ' assists')}).` });
  if (v.next) out.push({ q: `When do the ${v.common} play next?`, a: `${v.next.tonight ? 'Tonight' : `On ${v.next.when}`}, ${v.next.label.replace(/^(vs|at) /, (_, w) => (w === 'vs' ? 'at home against ' : 'away at '))}.` });
  return out;
}

// ─── Loader ──────────────────────────────────────────────────────────────────

type TeamRef = { id: number; abbrev: string; name: string };

// Every NHL franchise id → tri-code and full name (changes almost never).
async function teamRefs(): Promise<TeamRef[]> {
  const res = await fetch('https://api.nhle.com/stats/rest/en/team', { next: externalCache(604_800), signal: AbortSignal.timeout(8_000) } as RequestInit);
  if (!res.ok) throw new Error(`NHL team list ${res.status}`);
  const body = await res.json() as { data?: any[] };
  return (body.data ?? []).map(t => ({ id: t.id, abbrev: t.triCode, name: t.fullName }));
}

export async function buildTeamView(id: number, now = new Date()): Promise<TeamView | null> {
  const season = currentSeason();
  const today = etDate(now);
  const [refs, standingsRaw, rankings] = await Promise.all([
    teamRefs(),
    // No catch: without standings the page can't say anything, and a throw
    // keeps the last good page in the cache instead of caching a 404.
    getStandings(today).then(s => (s.standings ?? []) as any[]),
    fetchRankings().catch(() => null),
  ]);
  const ref = refs.find(t => t.id === id);
  const me = standingsRaw.find(t => t.teamAbbrev?.default === ref?.abbrev);
  if (!ref || !me) return null; // not a current NHL team
  if (!standingsRaw.length) throw new Error('NHL standings empty');
  const { abbrev } = ref;
  const idOf = new Map(refs.filter(r => standingsRaw.some(s => s.teamAbbrev?.default === r.abbrev)).map(r => [r.abbrev, r]));
  const hrefOf = (a: string) => { const r = idOf.get(a); return r ? teamUrl(r.id, r.name) : null; };

  const rows = divisionRows(standingsRaw, abbrev, hrefOf);
  const [stats, roster, schedules, summary] = await Promise.all([
    getTeamSeasonStats(abbrev).catch(e => { console.error('team club-stats', abbrev, String(e)); return null; }) as Promise<any>,
    getTeamRoster(abbrev, season).catch(e => { console.error('team roster', abbrev, String(e)); return null; }) as Promise<any>,
    Promise.all(rows.map(r => getTeamScheduleNow(r.abbrev).then((s: any) => [r.abbrev, (s.games ?? []) as any[]] as const).catch(() => [r.abbrev, [] as any[]] as const))),
    // sort=teamId: statsRows sorts by playerId otherwise, which a team report lacks.
    statsRows(`https://api.nhle.com/stats/rest/en/team/summary?sort=teamId&cayenneExp=${encodeURIComponent(`seasonId=${season} and gameTypeId=2`)}`, { revalidate: 21_600 }).catch(() => [] as any[]),
  ]);
  const games = new Map(schedules).get(abbrev) ?? [];
  const done = games.filter(finished);
  const results = done.map(g => resultOf(g, abbrev));
  const last10 = results.slice(-10);
  const upcoming = games.filter(g => !finished(g) && g.gameType === 2 && (g.gameDate ?? '') >= today).slice(0, 5);

  // Who was in the last five games (box scores, cached like any finished game).
  const recentIds = done.slice(-5).reverse().map(g => g.id as number);
  const boxes = await Promise.all(recentIds.map(gid => getGameBoxscore(gid).catch(() => null)));
  // A copy cached before the game was played has no players: skip it rather
  // than call the whole roster missing.
  const played = boxes.filter(Boolean).map((b: any) => {
    const side = b.homeTeam?.abbrev === abbrev ? 'homeTeam' : 'awayTeam';
    const pg = b.playerByGameStats?.[side] ?? {};
    return new Set<number>(['forwards', 'defense', 'goalies'].flatMap(k => (pg[k] ?? []).map((p: any) => p.playerId as number)));
  }).filter(set => set.size >= 15);

  const skaters: any[] = stats?.skaters ?? [];
  const goalies: any[] = stats?.goalies ?? [];
  const rosterAll: any[] = roster ? ['forwards', 'defensemen', 'goalies'].flatMap(k => roster[k] ?? []) : [];
  const numberOf = new Map<number, number>(rosterAll.map(p => [p.id, p.sweaterNumber]));
  const gpById = new Map<number, number>([...skaters, ...goalies].map(p => [p.playerId, p.gamesPlayed ?? 0]));
  const heatByPlayer: Record<number, number> = (rankings as any)?.heatByPlayer ?? {};
  const teamHeat: Record<string, number> = (rankings as any)?.teamHeat ?? {};

  const gdOrder = [...standingsRaw].sort((a, b) => (b.goalDifferential ?? 0) - (a.goalDifferential ?? 0));
  const gdRank = 1 + gdOrder.filter(t => (t.goalDifferential ?? 0) > (me.goalDifferential ?? 0)).length;
  const heatOrder = Object.entries(teamHeat).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const powerIdx = heatOrder.findIndex(([a]) => a === abbrev);

  const updated = new Date(`${today}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const division = me.divisionName ?? '';
  const common = me.teamCommonName?.default ?? ref.name;
  const hr = homeRoad(me);
  const l10 = record(me.l10Wins ?? 0, me.l10Losses ?? 0, me.l10OtLosses ?? 0);
  const gf10 = last10.reduce((s, r) => s + Number(r.score.split('–')[0]), 0), ga10 = last10.reduce((s, r) => s + Number(r.score.split('–')[1]), 0);

  const nextGame = upcoming[0];
  const next = nextGame ? (() => {
    const home = nextGame.homeTeam.abbrev === abbrev;
    const opp = home ? nextGame.awayTeam : nextGame.homeTeam;
    // Full name: "at New York" could be either New York team.
    const oppName = [opp.placeName?.default, opp.commonName?.default].filter(Boolean).join(' ') || opp.abbrev;
    return {
      label: `${home ? 'vs' : 'at'} ${oppName}`,
      when: nextGame.gameDate === today ? 'Tonight' : dayLabel(nextGame.gameDate),
      href: gameUrl(nextGame.id, nextGame.awayTeam.abbrev, nextGame.homeTeam.abbrev, nextGame.gameDate),
      tonight: nextGame.gameDate === today,
    };
  })() : null;

  const tiles: TeamView['tiles'] = [
    { value: ordinal(rows.find(r => r.me)?.place ?? 0), sub: division },
    { value: String(me.points ?? 0), sub: 'points' },
    { value: record(me.wins ?? 0, me.losses ?? 0, me.otLosses ?? 0), sub: 'record' },
    { value: signed(me.goalDifferential ?? 0), sub: `goal diff · ${ordinal(gdRank)} NHL`, tone: (me.goalDifferential ?? 0) > 0 ? 'up' : (me.goalDifferential ?? 0) < 0 ? 'down' : undefined },
  ];
  const leaders = leadersOf(skaters, goalies);
  const form = { tiles: last10, record: l10, goals: `${gf10}–${ga10}`, home: hr.home, road: hr.road };
  const confPlace = me.conferenceSequence ?? null, leaguePlace = me.leagueSequence ?? null;

  const view: TeamView = {
    id, abbrev, name: ref.name, place: me.placeName?.default ?? ref.name.replace(` ${common}`, ''), common,
    division, conference: me.conferenceName ?? '', season: `${season.slice(0, 4)}–${season.slice(6, 8)}`,
    updated, updatedIso: today,
    tiles,
    verdict: verdictOf(rows, division, results, l10),
    standings: rows, confPlace, leaguePlace,
    race: raceLines(Object.fromEntries(schedules.map(([a, g]) => [a, pointsAfterEachGame(g, a)])), rows),
    form,
    power: powerIdx >= 0 ? { rank: powerIdx + 1, of: heatOrder.length } : null,
    ladders: [
      ladderOf(summary, id, 'goalsForPerGame', 'Goals scored a game', true, 'dec'),
      ladderOf(summary, id, 'goalsAgainstPerGame', 'Goals allowed a game', false, 'dec'),
      ladderOf(summary, id, 'powerPlayPct', 'Power play', true, 'pct'),
      ladderOf(summary, id, 'penaltyKillPct', 'Penalty kill', true, 'pct'),
    ].filter((l): l is Ladder => l != null),
    leaders,
    hot: hotOf(skaters, heatByPlayer),
    out: outOfLineup(rosterAll, played, gpById),
    next,
    nations: nationGroups(rosterAll),
    faq: [],
    schedule: {
      next: upcoming.map(g => {
        const home = g.homeTeam.abbrev === abbrev;
        return { date: g.gameDate, opp: home ? g.awayTeam.abbrev : g.homeTeam.abbrev, home, href: gameUrl(g.id, g.awayTeam.abbrev, g.homeTeam.abbrev, g.gameDate) };
      }),
      results: [...last10].reverse().map(r => ({ date: r.date, opp: r.opp, home: r.home, href: r.href, result: r })),
    },
    skaters: [...skaters].sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || (b.goals ?? 0) - (a.goals ?? 0)).map(p => ({
      number: numberOf.get(p.playerId) ?? null, name: fullName(p), href: urlOf(p), pos: p.positionCode ?? '',
      gp: p.gamesPlayed ?? 0, g: p.goals ?? 0, a: p.assists ?? 0, p: p.points ?? 0, heat: heatByPlayer[p.playerId] ?? null,
    })),
    goalies: [...goalies].sort((a, b) => (b.gamesPlayed ?? 0) - (a.gamesPlayed ?? 0)).map(g => ({
      name: fullName(g), href: urlOf(g), gp: g.gamesPlayed ?? 0, w: g.wins ?? 0, sv: g.savePercentage ?? null, gaa: g.goalsAgainstAverage ?? null,
    })),
  };
  view.faq = faqOf({ ...view, me: rows.find(r => r.me) });
  return view;
}
/* eslint-enable @typescript-eslint/no-explicit-any */
