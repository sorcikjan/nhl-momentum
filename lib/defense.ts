// Defensive ranking (agreed 2026-12-08): how much less the opponent shoots
// while a skater is on the ice at 5-on-5, against his own team with him on the
// bench, over his last five games, next to the same number for the season.
// "Opponents shoot 22% less with him on the ice" — a share every fan reads.
//
// Shot attempts (goals, shots on goal, missed and blocked shots) come from the
// NHL play-by-play; who was on the ice from the shift charts. The shift API is
// empty for about a third of games (Dec 2026), so those come from the HTML
// time-on-ice reports instead (verified identical to the second).
//
// It rewards puck possession as much as defending: a line that keeps the puck
// gives up few shots (McDavid and Draisaitl led the season in Dec 2026). That
// is true and said on the page, not hidden.
//
// No database: the pipeline keeps one state document in Blobs (DefenseState)
// and the finished view (lib/defense-store.ts).

export const WINDOW = 5;                 // last five games, like Heat
export const MIN_TOI_SEC = 60 * 60;      // 60 min at 5-on-5 in those games
export const KEEP_GAMES = 8;             // per player, newest first
export const FRESH_DAYS = 7;             // last game within a week of the newest game

const sec = (t: string) => { const [m, s] = t.split(':').map(Number); return m * 60 + s; };
const PERIOD = 1200;

export type Shift = { playerId: number; teamId: number; start: number; end: number }; // game seconds, periods 1–3
export type Roster = { playerId: number; teamId: number; sweaterNumber: number; positionCode: string; name: string; team: string };

// ─── Shifts ─────────────────────────────────────────────────────────────────

// api.nhle.com/stats/rest/en/shiftcharts rows (typeCode 517 = a shift; 505 = goal events).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function apiShifts(rows: any[]): Shift[] {
  return rows
    .filter(r => r.typeCode === 517 && r.period >= 1 && r.period <= 3 && r.startTime && r.endTime)
    .map(r => ({ playerId: r.playerId, teamId: r.teamId, start: (r.period - 1) * PERIOD + sec(r.startTime), end: (r.period - 1) * PERIOD + sec(r.endTime) }))
    .filter(s => s.end > s.start);
}

// One team's HTML time-on-ice report (nhl.com/scores/htmlreports/<season>/TH|TV<game>.HTM):
// a block per player headed "NN LAST, FIRST", then rows of
// shift · period · start (elapsed / remaining) · end (elapsed / remaining) · duration.
const HTML_ROW = /\|(\d+)\|(\d|OT)\|(\d+:\d\d) \/ \d+:\d\d\|(\d+:\d\d) \/ \d+:\d\d\|/g;
export function htmlShifts(html: string, teamId: number, byNumber: Map<number, number>): Shift[] {
  const out: Shift[] = [];
  for (const block of html.split('class="playerHeading').slice(1)) {
    const t = block.replace(/&nbsp;/g, ' ').replace(/<[^>]+>/g, '|').replace(/(\s*\|\s*)+/g, '|');
    const num = /(\d+) [A-Z]/.exec(t.slice(0, 80));
    const playerId = num ? byNumber.get(Number(num[1])) : undefined;
    if (playerId == null) continue;
    for (const m of t.matchAll(HTML_ROW)) {
      if (m[2] === 'OT') continue;
      const p = Number(m[2]);
      const s = { playerId, teamId, start: (p - 1) * PERIOD + sec(m[3]), end: (p - 1) * PERIOD + sec(m[4]) };
      if (s.end > s.start) out.push(s);
    }
  }
  return out;
}

// ─── One game ───────────────────────────────────────────────────────────────

export type PlayerGame = { toi: number; ca: number; offToi: number; offCa: number }; // seconds, attempts
export type GameOnIce = { gameId: number; date: string; players: Record<number, PlayerGame>; roster: Record<number, Roster> };

const ATTEMPTS = new Set(['shot-on-goal', 'missed-shot', 'blocked-shot', 'goal']);
const EVEN = '1551'; // away goalie, away skaters, home skaters, home goalie

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function gameOnIce(pbp: any, shifts: Shift[]): GameOnIce | null {
  if (!shifts.length) return null;
  const teams: [number, number] = [pbp.awayTeam.id, pbp.homeTeam.id];
  const abbrev: Record<number, string> = { [pbp.awayTeam.id]: pbp.awayTeam.abbrev, [pbp.homeTeam.id]: pbp.homeTeam.abbrev };
  const roster: Record<number, Roster> = {};
  for (const r of pbp.rosterSpots ?? []) {
    roster[r.playerId] = {
      playerId: r.playerId, teamId: r.teamId, sweaterNumber: r.sweaterNumber, positionCode: r.positionCode,
      name: `${r.firstName?.default ?? ''} ${r.lastName?.default ?? ''}`.trim(), team: abbrev[r.teamId] ?? '',
    };
  }
  const isGoalie = (id: number) => roster[id]?.positionCode === 'G';
  const end = Math.max(...shifts.map(s => s.end));

  // Who is on the ice in each second (s, s+1].
  const on: number[][] = Array.from({ length: end }, () => []);
  for (const s of shifts) for (let t = s.start; t < s.end; t++) on[t].push(s.playerId);

  const toi = new Map<number, number>();
  const teamToi = new Map<number, number>();
  for (const ps of on) {
    const sk = teams.map(t => ps.filter(p => roster[p]?.teamId === t && !isGoalie(p)));
    const gl = teams.map(t => ps.some(p => roster[p]?.teamId === t && isGoalie(p)));
    if (sk[0].length !== 5 || sk[1].length !== 5 || !gl[0] || !gl[1]) continue;
    teams.forEach((t, i) => {
      teamToi.set(t, (teamToi.get(t) ?? 0) + 1);
      for (const p of sk[i]) toi.set(p, (toi.get(p) ?? 0) + 1);
    });
  }

  const ca = new Map<number, number>();
  const teamCa = new Map<number, number>();
  for (const x of pbp.plays ?? []) {
    if (!ATTEMPTS.has(x.typeDescKey) || x.situationCode !== EVEN) continue;
    const period = x.periodDescriptor?.number ?? 0;
    if (period < 1 || period > 3) continue;
    const shooter = x.details?.shootingPlayerId ?? x.details?.scoringPlayerId;
    const shootingTeam = roster[shooter]?.teamId;
    if (shootingTeam == null) continue;
    const defending = shootingTeam === teams[0] ? teams[1] : teams[0];
    const t = (period - 1) * PERIOD + sec(x.timeInPeriod);
    teamCa.set(defending, (teamCa.get(defending) ?? 0) + 1);
    for (const s of shifts) {
      if (s.teamId === defending && s.start < t && t <= s.end && !isGoalie(s.playerId)) ca.set(s.playerId, (ca.get(s.playerId) ?? 0) + 1);
    }
  }

  const players: Record<number, PlayerGame> = {};
  for (const [p, t] of toi) {
    const team = roster[p].teamId;
    const c = ca.get(p) ?? 0;
    players[p] = { toi: t, ca: c, offToi: (teamToi.get(team) ?? 0) - t, offCa: (teamCa.get(team) ?? 0) - c };
  }
  return { gameId: pbp.id, date: pbp.gameDate, players, roster };
}

// ─── Running state (one Blobs document) ─────────────────────────────────────

type Sums = [toi: number, ca: number, offToi: number, offCa: number];
export type RecentGame = [gameId: number, date: string, toi: number, ca: number, offToi: number, offCa: number];
export type DefenseState = {
  season: string;
  games: Record<number, string>;                  // processed gameId → date
  totals: Record<number, Sums>;                   // whole season
  recent: Record<number, { name: string; team: string; pos: string; games: RecentGame[] }>;
};

export const emptyState = (season: string): DefenseState => ({ season, games: {}, totals: {}, recent: {} });

// Adds one game; a game already in the state is ignored, so reruns are safe.
export function addGame(st: DefenseState, g: GameOnIce): DefenseState {
  if (st.games[g.gameId]) return st;
  st.games[g.gameId] = g.date;
  for (const [id, v] of Object.entries(g.players)) {
    const pid = Number(id);
    const t = st.totals[pid] ?? [0, 0, 0, 0];
    st.totals[pid] = [t[0] + v.toi, t[1] + v.ca, t[2] + v.offToi, t[3] + v.offCa];
    const r = g.roster[pid];
    const prev = st.recent[pid];
    const games = [...(prev?.games ?? []), [g.gameId, g.date, v.toi, v.ca, v.offToi, v.offCa] as RecentGame]
      .sort((a, b) => b[1].localeCompare(a[1]) || b[0] - a[0]).slice(0, KEEP_GAMES);
    // Name and team from his newest game (trades).
    const newest = games[0][0] === g.gameId || !prev;
    st.recent[pid] = { name: newest ? r.name : prev.name, team: newest ? r.team : prev.team, pos: r.positionCode, games };
  }
  return st;
}

// ─── The ranking ────────────────────────────────────────────────────────────

// (on-ice attempts against per 60 − off-ice per 60) / off-ice per 60: −0.22 = 22% fewer.
export function relative(s: Sums): number | null {
  const [toi, ca, offToi, offCa] = s;
  if (toi <= 0 || offToi <= 0 || offCa <= 0) return null;
  const on = ca / toi, off = offCa / offToi;
  return (on - off) / off;
}

export type DefenseRow = {
  rank: number; playerId: number; name: string; team: string; pos: string; href: string;
  rel: number; seasonRel: number | null; toiPerGame: number; games: number;
};
export type DefenseView = { asOf: string; rows: DefenseRow[] };

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function defenseView(st: DefenseState): DefenseView {
  const dates = Object.values(st.games).sort();
  const asOf = dates[dates.length - 1] ?? '';
  const fresh = asOf ? new Date(Date.parse(`${asOf}T00:00:00Z`) - FRESH_DAYS * 86_400_000).toISOString().slice(0, 10) : '';
  const rows: DefenseRow[] = [];
  for (const [id, p] of Object.entries(st.recent)) {
    if (p.pos === 'G' || p.games.length < WINDOW || p.games[0][1] < fresh) continue;
    const last = p.games.slice(0, WINDOW);
    const sums = last.reduce<Sums>((a, g) => [a[0] + g[2], a[1] + g[3], a[2] + g[4], a[3] + g[5]], [0, 0, 0, 0]);
    if (sums[0] < MIN_TOI_SEC) continue;
    const rel = relative(sums);
    if (rel == null) continue;
    const total = st.totals[Number(id)];
    rows.push({
      rank: 0, playerId: Number(id), name: p.name, team: p.team, pos: p.pos,
      href: `/players/${id}/${slug(p.name)}`,
      rel, seasonRel: total ? relative(total) : null, toiPerGame: sums[0] / WINDOW / 60, games: last.length,
    });
  }
  rows.sort((a, b) => a.rel - b.rel || a.playerId - b.playerId);
  rows.forEach((r, i) => { r.rank = i + 1; });
  return { asOf, rows };
}

// "22% fewer" / "8% more": the share every row and sentence uses.
export function relText(rel: number): { pct: number; word: 'fewer' | 'more' | 'same' } {
  const pct = Math.round(Math.abs(rel) * 100);
  return { pct, word: pct === 0 ? 'same' : rel < 0 ? 'fewer' : 'more' };
}
