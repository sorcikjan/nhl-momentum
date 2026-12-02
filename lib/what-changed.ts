// "What changed" — the homepage's data stories (agreed design 2026-12-02,
// docs/design/homepage-stories/variants-v3*.html, variant A2): a player against
// his own normal, told as one sentence with one highlighted number and a callout
// tag. Computed once a day by /api/ingest/what-changed and saved to Blobs; the
// homepage only reads the result.
//
// The sentence is assembled from the numbers below and nothing else
// (docs/editorial/house-style.md: write only what the data shows).

export type SkaterGame = { date: string; teamId: number; toi: number; goals: number; assists: number };
export type GoalieGame = { date: string; teamId: number; shots: number; goalsAgainst: number };
export type Person = { id: number; first: string; last: string; team: string; photo: string | null };

export type StoryKind = 'bigger-role' | 'point-streak' | 'goal-streak' | 'breakout' | 'slump' | 'locked-in' | 'leaky';
export type Story = {
  kind: StoryKind; tag: string; tone: 'hot' | 'cold';
  playerId: number; first: string; last: string; team: string; photo: string | null;
  // pre + hi + post is the sentence; hi is the highlighted number.
  pre: string; hi: string; post: string;
  score: number;
};

const TAGS: Record<StoryKind, string> = {
  'bigger-role': 'Bigger role', 'point-streak': 'Point streak', 'goal-streak': 'Scoring streak',
  breakout: 'Breakout', slump: 'Slump', 'locked-in': 'Locked in', leaky: 'Struggling',
};
const COLD: StoryKind[] = ['slump', 'leaky'];

const LAST = 5;
const MIN_GAMES = LAST + 7;          // a normal needs at least 7 games before the last 5
const MAX_IDLE_DAYS = 4;             // the latest game must be recent: no stories about injured players

export const mmss = (sec: number) => {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const svPct = (v: number) => `.${String(Math.round(v * 1000)).padStart(3, '0')}`.replace('.1000', '1.000');
const pts = (rs: SkaterGame[]) => rs.reduce((n, r) => n + r.goals + r.assists, 0);
const goals = (rs: SkaterGame[]) => rs.reduce((n, r) => n + r.goals, 0);
const avgToi = (rs: SkaterGame[]) => rs.reduce((n, r) => n + r.toi, 0) / rs.length;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

function tail<T>(rows: T[], test: (r: T) => boolean): number {
  let k = 0;
  for (let i = rows.length - 1; i >= 0 && test(rows[i]); i--) k++;
  return k;
}

function story(kind: StoryKind, p: Person, pre: string, hi: string, post: string, score: number): Story {
  return {
    kind, tag: TAGS[kind], tone: COLD.includes(kind) ? 'cold' : 'hot',
    playerId: p.id, first: p.first, last: p.last, team: p.team, photo: p.photo,
    pre: `${p.first} ${p.last}${pre}`, hi, post, score,
  };
}

// Every story one skater's season supports. `rows` in date order.
export function skaterStories(p: Person, rows: SkaterGame[], latest: string): Story[] {
  if (rows.length < MIN_GAMES || daysBetween(rows[rows.length - 1].date, latest) > MAX_IDLE_DAYS) return [];
  const out: Story[] = [];
  const L = rows.slice(-LAST), B = rows.slice(0, -LAST);
  const baseToi = avgToi(B), lastToi = avgToi(L);

  // Bigger role: 2:30+ and 18%+ more ice time a game than his normal.
  if (lastToi - baseToi >= 150 && lastToi / baseToi >= 1.18) {
    const g = goals(L), pt = pts(L);
    const result = g >= 2 ? ` He has ${plural(g, 'goal')} in the last ${LAST}.`
      : pt >= 3 ? ` He has ${plural(pt, 'point')} in the last ${LAST}.` : '';
    out.push(story('bigger-role', p, `'s ice time jumped from ${mmss(baseToi)} to `, mmss(lastToi), ` a game.${result}`,
      (lastToi - baseToi) / 60 * (1 + pt / 3)));
  }

  // Point streak: a point in 6+ straight games.
  const ps = tail(rows, r => r.goals + r.assists > 0);
  if (ps >= 6) {
    out.push(story('point-streak', p, ' has a point in ', `${ps} straight`, ` games, ${plural(pts(rows.slice(-ps)), 'point')} in all.`,
      ps * 1.2 + pts(rows.slice(-ps)) / 3));
  }

  // Scoring streak: a goal in 4+ straight games.
  const gs = tail(rows, r => r.goals > 0);
  if (gs >= 4) {
    out.push(story('goal-streak', p, ' has scored in ', `${gs} straight`, ` games, ${plural(goals(rows.slice(-gs)), 'goal')} in all.`,
      gs * 2.2));
  }

  // Breakout: 7+ points in the last 5 from a player under half a point a game.
  if (pts(L) >= 7 && pts(B) / B.length < 0.5) {
    out.push(story('breakout', p, ' has ', `${pts(L)} points`, ` in his last ${LAST} games, after ${pts(B)} in ${B.length} before that.`,
      pts(L) * 1.3));
  }

  // Slump: a 0.8+ points-a-game player without a point in 5+ straight.
  const dry = tail(rows, r => r.goals + r.assists === 0);
  const before = rows.slice(0, rows.length - dry);
  if (dry >= LAST && before.length >= 10 && pts(before) / before.length >= 0.8) {
    out.push(story('slump', p, ' has ', '0 points', ` in ${dry} games, after ${pts(before)} in his first ${before.length}.`,
      dry * 1.1 + pts(before) / before.length * 3));
  }
  return out;
}

// Goalies: starts with 10+ shots only, so a relief appearance doesn't count.
export function goalieStories(p: Person, all: GoalieGame[], latest: string): Story[] {
  const rows = all.filter(r => r.shots >= 10);
  if (rows.length < LAST + 8 || daysBetween(rows[rows.length - 1].date, latest) > MAX_IDLE_DAYS) return [];
  const sv = (rs: GoalieGame[]) => {
    const shots = rs.reduce((n, r) => n + r.shots, 0);
    return (shots - rs.reduce((n, r) => n + r.goalsAgainst, 0)) / shots;
  };
  const L = rows.slice(-LAST), B = rows.slice(0, -LAST);
  const d = sv(L) - sv(B);
  if (d >= 0.03 && sv(L) >= 0.915) {
    return [story('locked-in', p, ' has stopped ', svPct(sv(L)), ` of shots in his last ${LAST} starts, up from ${svPct(sv(B))}.`, d * 250)];
  }
  if (d <= -0.03 && sv(B) >= 0.9) {
    return [story('leaky', p, `'s save percentage fell to `, svPct(sv(L)), ` in his last ${LAST} starts, from ${svPct(sv(B))}.`, -d * 250)];
  }
  return [];
}

// The homepage shows `n`: strongest first, one per player and per kind, and at
// least one cold story when there is one, so it isn't only good news.
export function pickStories(all: Story[], n = 3): Story[] {
  const sorted = [...all].sort((a, b) => b.score - a.score);
  const pick: Story[] = [];
  for (const s of sorted) {
    if (pick.length === n) break;
    if (pick.some(x => x.playerId === s.playerId || x.kind === s.kind)) continue;
    pick.push(s);
  }
  if (!pick.some(s => s.tone === 'cold')) {
    const cold = sorted.find(s => s.tone === 'cold' && !pick.some(x => x.playerId === s.playerId));
    if (cold) pick.splice(Math.min(pick.length, n - 1), 1, cold);
  }
  return pick;
}

// The NHL API keeps the plain spelling as `default` and the accented one under a
// language key ({ default: 'Jiri', cs: 'Jiří' }). House style wants the accents:
// use a variant that is the same name once accents are stripped.
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
export function accented(name: Record<string, string> | undefined, fallback: string): string {
  if (!name?.default) return fallback;
  const v = Object.values(name).find(x => x !== name.default && plain(x) === plain(name.default));
  return v ?? name.default;
}

export function withName(s: Story, first: string, last: string): Story {
  return { ...s, first, last, pre: `${first} ${last}${s.pre.slice(`${s.first} ${s.last}`.length)}` };
}
