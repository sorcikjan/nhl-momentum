// A finished game told visually (game page v2, 2026-12-24): every goal on a
// timeline, the result in one line with a comparison, team stats as bars with
// their context, each team's next game. Pure functions over NHL API data the
// page already reads (score feed, right-rail team stats, standings, schedule).

export type Side = 'away' | 'home';

export type TimelineGoal = {
  minute: number;        // game minute, 0–60 in regulation, 60+ in overtime
  period: number;
  when: string;          // "2nd 14:20", "OT 2:11"
  side: Side;
  strength: string;      // 'ev' | 'pp' | 'sh'
  scorer: string;        // "P. Buchnevich"
  playerId: number;
  away: number;          // score after the goal
  home: number;
  href: string | null;   // the clip on NHL.com
};

export type Timeline = { goals: TimelineGoal[]; lastPeriodType: string | null; periods: number };

const ORD = ['', '1st', '2nd', '3rd'];
const periodLabel = (p: number) => (p <= 3 ? ORD[p] : p === 4 ? 'OT' : `${p - 3}OT`);
const clock = (t: string) => t.replace(/^0(?=\d:)/, '');
const toMin = (t: string) => { const [m, s] = (t || '0:00').split(':').map(Number); return (m || 0) + (s || 0) / 60; };

// The game's goals from the NHL score feed (getScore), shootout excluded.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function gameTimeline(scoreFeed: any, gameId: number): Timeline | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = ((scoreFeed?.games ?? []) as any[]).find(x => x.id === gameId);
  if (!g) return null;
  const home = g.homeTeam?.abbrev;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const goals: TimelineGoal[] = ((g.goals ?? []) as any[])
    .filter(gl => gl.periodDescriptor?.periodType !== 'SO')
    .map(gl => {
      const period = gl.periodDescriptor?.number ?? gl.period ?? 1;
      return {
        minute: (period - 1) * 20 + toMin(gl.timeInPeriod),
        period,
        when: `${periodLabel(period)} ${clock(gl.timeInPeriod ?? '')}`.trim(),
        side: gl.teamAbbrev === home ? 'home' : 'away',
        strength: gl.strength ?? 'ev',
        scorer: gl.name?.default ?? '',
        playerId: gl.playerId,
        away: gl.awayScore ?? 0,
        home: gl.homeScore ?? 0,
        href: gl.highlightClipSharingUrl ?? null,
      } as TimelineGoal;
    });
  const periods = Math.max(3, ...goals.map(x => x.period));
  return { goals, lastPeriodType: g.gameOutcome?.lastPeriodType ?? null, periods };
}

// Goals that hand the lead from one team to the other (a tie in between counts).
export function leadChanges(goals: TimelineGoal[]): number {
  let leader = 0, changes = 0;
  for (const g of goals) {
    const d = Math.sign(g.away - g.home);
    if (d !== 0 && leader !== 0 && d !== leader) changes++;
    if (d !== 0) leader = d;
  }
  return changes;
}

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen'];
const word = (n: number) => WORDS[n] ?? String(n);
const dash = (a: number, b: number) => `${a}–${b}`;

type Team = { abbrev: string; place: string };

// The result in one line, from the goals alone: how many, how it swung, and
// what decided it. Null without goal data.
export function gameAnswer(t: Timeline | null, away: Team, home: Team): string | null {
  if (!t || !t.goals.length) return null;
  const last = t.goals[t.goals.length - 1];
  const so = t.lastPeriodType === 'SO';
  // In a shootout the feed's final score is still tied; the page knows the winner.
  const winSide: Side | null = last.away > last.home ? 'away' : last.home > last.away ? 'home' : null;
  const lc = leadChanges(t.goals);
  const head = `${word(t.goals.length)} goal${t.goals.length === 1 ? '' : 's'}${lc >= 2 ? `, ${word(lc).toLowerCase()} lead changes` : ''}`;
  if (so || !winSide) return `${head}: tied ${dash(last.away, last.home)} after overtime, decided in a shootout.`;

  const W = winSide === 'away' ? away : home;
  const L = winSide === 'away' ? home : away;
  const lead = (g: TimelineGoal) => (winSide === 'away' ? g.away - g.home : g.home - g.away);
  const lScore = (g: TimelineGoal) => (winSide === 'away' ? g.home : g.away);
  const wScore = (g: TimelineGoal) => (winSide === 'away' ? g.away : g.home);

  // The winner trailed at some point: the comeback is the story.
  let lastBehind = -1;
  t.goals.forEach((g, i) => { if (lead(g) < 0) lastBehind = i; });
  // An overtime winner is the headline either way.
  if (last.period >= 4) {
    const g = lastBehind >= 0 ? t.goals[lastBehind] : null;
    const before = g ? `${L.place} led ${dash(lScore(g), wScore(g))}, then ` : '';
    return `${head}: ${before}${last.scorer} won it ${clock(last.when.split(' ')[1] ?? '')} into overtime.`;
  }
  if (lastBehind >= 0) {
    const g = t.goals[lastBehind];
    const after = t.goals.slice(lastBehind + 1);
    const allW = after.every(x => x.side === winSide);
    return allW
      ? `${head}: ${W.place} scored the last ${word(after.length).toLowerCase()} after ${L.place} led ${dash(lScore(g), wScore(g))}.`
      : `${head}: ${W.place} came back after ${L.place} led ${dash(lScore(g), wScore(g))}.`;
  }
  // Never behind: led from the first goal on, or broke a tie for good.
  if (t.goals[0].side === winSide && t.goals.every(g => lead(g) > 0)) {
    return `${head}: ${W.place} scored first and never let ${L.place} draw level.`;
  }
  let decider = t.goals[0];
  t.goals.forEach((g, i) => { if (lead(g) === 1 && (i === 0 || lead(t.goals[i - 1]) === 0)) decider = g; });
  const tie = wScore(decider) - 1;
  return `${head}: ${decider.scorer} broke a ${dash(tie, tie)} tie at ${decider.when}.`;
}

// Goals a game, both teams together, from the standings on the game's date.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function leagueGoalsPerGame(standings: any): number | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (standings?.standings ?? []) as any[];
  const gf = rows.reduce((s, r) => s + (r.goalFor ?? 0), 0);
  const gp = rows.reduce((s, r) => s + (r.gamesPlayed ?? 0), 0);
  return gp > 0 ? Math.round((2 * gf / gp) * 10) / 10 : null;
}

export type StatBar = { label: string; away: number; home: number; awayText: string; homeText: string; context: string | null };

const frac = (v: unknown): [number, number] | null => {
  const [a, b] = String(v ?? '').split('/').map(Number);
  return Number.isFinite(a) && Number.isFinite(b) ? [a, b] : null;
};
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

// Team stats as two-sided bars, each with the comparison that makes it mean
// something (finishing rate for shots, share of goals for the power play).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function statBars(teamGameStats: any[], goals: { away: number; home: number }, names: { away: string; home: string }): StatBar[] {
  const cat = (k: string) => teamGameStats.find(s => s.category === k);
  const out: StatBar[] = [];
  const sog = cat('sog');
  if (sog) {
    const a = Number(sog.awayValue) || 0, h = Number(sog.homeValue) || 0;
    out.push({ label: 'Shots on goal', away: a, home: h, awayText: String(a), homeText: String(h),
      context: a && h ? `${names.away} scored on ${pct(goals.away, a)}% of their shots, ${names.home} on ${pct(goals.home, h)}%` : null });
  }
  const pp = cat('powerPlay');
  const pa = frac(pp?.awayValue), ph = frac(pp?.homeValue);
  if (pa && ph && (pa[1] || ph[1])) {
    const ppGoals = pa[0] + ph[0], all = goals.away + goals.home;
    out.push({ label: 'Power play', away: pa[0], home: ph[0], awayText: `${pa[0]}/${pa[1]}`, homeText: `${ph[0]}/${ph[1]}`,
      context: all ? `${ppGoals} of the ${all} goals came on the power play` : null });
  }
  const fo = cat('faceoffWinningPctg');
  if (fo) {
    const a = Math.round(Number(fo.awayValue) * 100), h = Math.round(Number(fo.homeValue) * 100);
    out.push({ label: 'Faceoffs won', away: a, home: h, awayText: `${a}%`, homeText: `${h}%`, context: null });
  }
  for (const [k, label] of [['hits', 'Hits'], ['blockedShots', 'Blocked shots']] as const) {
    const c = cat(k);
    if (c) out.push({ label, away: Number(c.awayValue) || 0, home: Number(c.homeValue) || 0, awayText: String(c.awayValue), homeText: String(c.homeValue), context: null });
  }
  return out;
}

// One headline for the numbers: the shots told the same story as the score, or not.
export function numbersTitle(bars: StatBar[], winSide: Side | null, names: { away: string; home: string }): string {
  const sog = bars.find(b => b.label === 'Shots on goal');
  if (!sog || !winSide || sog.away === sog.home) return 'The game in numbers.';
  const shotSide: Side = sog.away > sog.home ? 'away' : 'home';
  const other = (s: Side) => (s === 'away' ? 'home' : 'away');
  return shotSide === winSide
    ? `${names[winSide]} outshot ${names[other(winSide)]} ${Math.max(sog.away, sog.home)}–${Math.min(sog.away, sog.home)}.`
    : `${names[shotSide]} shot more, ${names[winSide]} finished.`;
}

export type NextGame = { id: number; date: string; away: string; home: string; startTimeUTC: string | null };

// A team's first game after this one, from its season schedule (NHL API).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function nextGameAfter(schedule: any, afterDate: string): NextGame | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = ((schedule?.games ?? []) as any[])
    .filter(x => x.gameDate > afterDate && (x.gameType == null || x.gameType === 2 || x.gameType === 3))
    .sort((a, b) => (a.gameDate < b.gameDate ? -1 : 1))[0];
  if (!g) return null;
  return { id: g.id, date: g.gameDate, away: g.awayTeam?.abbrev, home: g.homeTeam?.abbrev, startTimeUTC: g.startTimeUTC ?? null };
}
