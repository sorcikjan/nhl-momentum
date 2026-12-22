// "Who scores tonight" (/goal-scorers), agreed 2026-12-22: every skater's chance
// to score at least one goal in tonight's games, answered first (three names,
// then the likeliest scorer in every game), with the track record next to it.
//
// The model, chosen by a backtest on 12,581 player games (1 Nov – 21 Dec 2026,
// only data from before each game):
//   expected goals λ = shots a game × share of shots that go in × opponent factor
//   chance to score  = 1 − e^(−λ)
// Shots a game and shooting % are pulled toward the league average for his
// position while his sample is small; the opponent factor is the shots that team
// allows a game against the league average, pulled toward 1 the same way.
// Recent form (last 5), the opposing goalie and home ice were tested and made
// the numbers no more accurate, so they are left out.
//
// No odds, no sportsbooks, "not betting advice". NHL API only, no database.

export const MIN_GP = 5;          // fewer games: too little to say anything
const SHOTS_K = 5;                // games of league-average shots added
const FINISH_K = 60;              // shots of league-average finishing added
const OPP_K = 10;                 // games of league-average shots allowed added

export type Pos = 'F' | 'D';
export const posGroup = (code: string): Pos => (code === 'D' ? 'D' : 'F');

export type League = Record<Pos, { shotsPerGame: number; shootingPct: number }>;
export type SkaterSeason = { id: number; name: string; pos: string; gp: number; goals: number; shots: number };
export type TeamDefense = { gp: number; shotsAgainstPerGame: number };

// League shots a game and shooting % for forwards and defensemen.
export function leagueRates(rows: SkaterSeason[]): League {
  const sum = { F: { gp: 0, g: 0, s: 0 }, D: { gp: 0, g: 0, s: 0 } };
  for (const r of rows) { const x = sum[posGroup(r.pos)]; x.gp += r.gp; x.g += r.goals; x.s += r.shots; }
  const rate = (x: { gp: number; g: number; s: number }) => ({ shotsPerGame: x.gp ? x.s / x.gp : 0, shootingPct: x.s ? x.g / x.s : 0 });
  return { F: rate(sum.F), D: rate(sum.D) };
}

// Shots allowed a game against the league average, pulled toward 1 for a team
// with few games. Unknown team: 1 (no adjustment).
export function opponentFactor(t: TeamDefense | undefined, leagueShotsAgainst: number): number {
  if (!t || !leagueShotsAgainst) return 1;
  return ((t.shotsAgainstPerGame * t.gp + OPP_K * leagueShotsAgainst) / (t.gp + OPP_K)) / leagueShotsAgainst;
}

export function chanceToScore(s: SkaterSeason, league: League, oppFactor = 1): number {
  const L = league[posGroup(s.pos)];
  const shotsPerGame = (s.shots + SHOTS_K * L.shotsPerGame) / (s.gp + SHOTS_K);
  const finish = (s.goals + FINISH_K * L.shootingPct) / (s.shots + FINISH_K);
  return 1 - Math.exp(-shotsPerGame * finish * oppFactor);
}

// ─── The page ───────────────────────────────────────────────────────────────

export type ScorerPick = {
  id: number; name: string; team: string; opp: string; home: boolean; pos: string;
  chance: number; gp: number; goals: number; shots: number;
  shotsPerGame: number; shootingPct: number; leagueShootingPct: number;
  shotsRankPct: number;          // share of his position he out-shoots (0–100)
  oppShotsAllowedRank: number;   // 1 = allows the most shots
  gameId: number; start: string;
  reason: string;
};
export type ScorerGame = { id: number; start: string; away: string; home: string; picks: ScorerPick[] };
// `pending`: the NHL API could not be read while the site was being built; the
// page fills in on its next hourly refresh.
export type ScorersView = { date: string; games: ScorerGame[]; top: ScorerPick[]; pending?: boolean };

// The one sentence under a top pick: the strongest of the three reasons, in numbers.
export function reasonFor(p: Pick<ScorerPick, 'pos' | 'gp' | 'goals' | 'shotsPerGame' | 'shootingPct' | 'leagueShootingPct' | 'shotsRankPct' | 'opp' | 'oppShotsAllowedRank'>): string {
  const season = `${p.goals} ${p.goals === 1 ? 'goal' : 'goals'} in ${p.gp} games.`;
  const spg = p.shotsPerGame.toFixed(1);
  if (p.shotsRankPct >= 97) return `Shoots ${spg} times a game, more than almost any ${p.pos === 'D' ? 'defenseman' : 'forward'}. ${season}`;
  if (p.shootingPct - p.leagueShootingPct >= 0.06) return `Scores on ${Math.round(p.shootingPct * 100)}% of his shots; the league average is ${Math.round(p.leagueShootingPct * 100)}%. ${season}`;
  if (p.oppShotsAllowedRank <= 5) {
    const rank = p.oppShotsAllowedRank === 1 ? 'the most' : `the ${ordinal(p.oppShotsAllowedRank)}-most`;
    return `${p.opp} allow ${rank} shots in the league. ${season}`;
  }
  return `${season.slice(0, -1)}, ${spg} shots a game.`;
}

export function ordinal(n: number): string {
  const v = n % 100;
  return `${n}${v >= 11 && v <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

export type TonightGame = { id: number; start: string; away: string; home: string };

export function buildScorers(input: {
  date: string;
  games: TonightGame[];
  season: SkaterSeason[];                            // every skater this season
  lineups: Record<string, number[]>;                 // team → skaters who dressed in its last game
  defense: Record<string, TeamDefense>;               // team → shots allowed
}, perGame = 5, topN = 3): ScorersView {
  const league = leagueRates(input.season);
  const da = Object.values(input.defense);
  const lgSA = da.reduce((a, t) => a + t.shotsAgainstPerGame * t.gp, 0) / Math.max(1, da.reduce((a, t) => a + t.gp, 0));
  const saRank = new Map(Object.entries(input.defense).sort((a, b) => b[1].shotsAgainstPerGame - a[1].shotsAgainstPerGame).map(([t], i) => [t, i + 1]));

  const pool: Record<Pos, number[]> = { F: [], D: [] };
  for (const s of input.season) if (s.gp >= 10) pool[posGroup(s.pos)].push(s.shots / s.gp);
  const pct = (pos: Pos, v: number) => (pool[pos].length ? Math.round((100 * pool[pos].filter(x => x < v).length) / pool[pos].length) : 0);
  const byId = new Map(input.season.map(s => [s.id, s]));

  const games: ScorerGame[] = input.games.map(g => {
    const picks: ScorerPick[] = [];
    for (const [team, opp, home] of [[g.away, g.home, false], [g.home, g.away, true]] as const) {
      for (const id of input.lineups[team] ?? []) {
        const s = byId.get(id);
        if (!s || s.gp < MIN_GP) continue;
        const pos = posGroup(s.pos);
        const p: ScorerPick = {
          id, name: s.name, team, opp, home, pos: s.pos,
          chance: chanceToScore(s, league, opponentFactor(input.defense[opp], lgSA)),
          gp: s.gp, goals: s.goals, shots: s.shots,
          shotsPerGame: s.shots / s.gp, shootingPct: s.shots ? s.goals / s.shots : 0, leagueShootingPct: league[pos].shootingPct,
          shotsRankPct: pct(pos, s.shots / s.gp), oppShotsAllowedRank: saRank.get(opp) ?? 16,
          gameId: g.id, start: g.start, reason: '',
        };
        p.reason = reasonFor(p);
        picks.push(p);
      }
    }
    picks.sort((a, b) => b.chance - a.chance || a.id - b.id);
    return { ...g, picks: picks.slice(0, perGame) };
  }).filter(g => g.picks.length).sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id);

  const top = games.flatMap(g => g.picks).sort((a, b) => b.chance - a.chance || a.id - b.id).slice(0, topN);
  return { date: input.date, games, top };
}

// ─── Track record ───────────────────────────────────────────────────────────
// From the backtest (scratch scripts, 22 Dec 2026): each night's top 10 by
// chance, scored with only data from before that night. Replace with the live
// nightly record once the worker stores picks and grades them.
export const RECORD = {
  since: '2026-11-01',
  through: '2026-12-21',
  nights: 49,
  playerGames: 12581,
  topTenScoredPct: 37,
  leagueScoredPct: 16,
  // what we said → what happened, %
  calibration: [[22.5, 21.9], [37.5, 37.2], [42.5, 41.2]] as [number, number][],
};
