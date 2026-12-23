// The three short-term rankings (attack = Heat, defense, goalies) shown the
// same way (agreed 2026-12-08, prototype "žebříčky s odznaky"): a badge with
// the player's place, his photo, one plain sentence and his season next to it.
// The place is the story; the number explains it.
import { relText, type DefenseRow } from './defense';
import { goalsSavedText, svPctText, type GoalieHotRow } from './goalie-hot-view';
import { minText } from './heat';
import type { HotView } from './hot-view';
import type { PlayerRowData } from './player-row';
import type { Ranks } from './ranks';

export type RankKind = 'attack' | 'defense' | 'goalies';

// Hex, not CSS variables: the badge glow mixes in alpha.
export const RANK_KINDS: Record<RankKind, { label: string; color: string; href: string }> = {
  attack: { label: 'Attack', color: '#ff5a24', href: '/hot' },
  defense: { label: 'Defense', color: '#3a88ff', href: '/hot/defense' },
  goalies: { label: 'Goalies', color: '#b18cff', href: '/hot/goalies' },
};

// Places with a badge; below this a row shows a plain number.
export const BADGE_MAX = 100;
export const badgeTier = (rank: number): 'top' | 'mid' | 'none' => (rank <= 10 ? 'top' : rank <= BADGE_MAX ? 'mid' : 'none');

export type RankEntry = {
  rank: number; playerId: number; name: string; team: string; pos: string; href: string; photo: string | null;
  line: string;   // "A point every 8 min"
  sub: string;    // "Season: every 21 min · 3G 8A in 5 games"
  // His places in the other rankings (a second ring on his photo), when known.
  ranks?: Ranks;
  // Attack only: why he is up there, one sentence; shown in place of `sub`,
  // with the last-5 numbers moved up next to team and position.
  why?: string;
  l5?: string;    // "4G 5A in 5"
};

// Forward or defenseman, for the position filter.
export const isDefense = (e: RankEntry) => e.pos === 'D';

export const mugshot = (id: number) => `https://assets.nhle.com/mugs/nhl/latest/${id}.png`;

export function ordinal(n: number): string {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

const join = (...parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(' · ');

// ─── Attack (Heat) ──────────────────────────────────────────────────────────

const attackLine = (value: string) => (value === '—' ? 'No points' : `A point every ${value}`);
const l5Text = (l5: string) => l5.replace(/^L5 /, '');

export function attackEntries(view: HotView): RankEntry[] {
  const out: RankEntry[] = [];
  const l = view.leader;
  if (l) {
    out.push({
      rank: 1, playerId: l.playerId, name: `${l.first} ${l.last}`, team: l.team, pos: l.pos, href: l.href, photo: l.photo ?? mugshot(l.playerId),
      line: attackLine(minText(l.ppm)),
      sub: join(l.seasonPpm ? `Season: every ${minText(l.seasonPpm)}` : null, `${l.goals}G ${l.assists}A in 5 games`),
      ranks: l.ranks, why: l.why || undefined, l5: `${l.goals}G ${l.assists}A in ${l.games || 5}`,
    });
  }
  const row = (r: PlayerRowData, i: number): RankEntry => ({
    rank: i + 2, playerId: r.playerId, name: r.name, team: r.team, pos: r.pos, href: r.href, photo: r.photo ?? mugshot(r.playerId),
    line: attackLine(r.value),
    sub: join(r.seasonValue ? `Season: every ${r.seasonValue}` : null, l5Text(r.l5)),
    ranks: r.ranks, why: r.why || undefined, l5: `${l5Text(r.l5)} in 5`,
  });
  return [...out, ...[...view.top, ...view.more].map(row)];
}

// ─── Defense ────────────────────────────────────────────────────────────────

const POS: Record<string, string> = { C: 'C', L: 'LW', R: 'RW', D: 'D' };
function shoot(rel: number, season = false): string {
  const t = relText(rel);
  if (t.word === 'same') return season ? 'same as team' : 'Opponents shoot as much as without him';
  return season ? `${t.pct}% ${t.word === 'fewer' ? 'less' : 'more'}` : `Opponents shoot ${t.pct}% ${t.word === 'fewer' ? 'less' : 'more'}`;
}

// `attack`: Heat places, for the second ring.
export function defenseEntries(rows: DefenseRow[], attack?: Record<number, number>): RankEntry[] {
  return rows.map(r => ({
    ranks: attack?.[r.playerId] ? { attack: attack[r.playerId] } : undefined,
    rank: r.rank, playerId: r.playerId, name: r.name, team: r.team, pos: POS[r.pos] ?? r.pos, href: r.href, photo: mugshot(r.playerId),
    line: shoot(r.rel),
    sub: join(r.seasonRel != null && `Season: ${shoot(r.seasonRel, true)}`, `${Math.round(r.toiPerGame)} min a game at 5-on-5`),
  }));
}

// ─── Goalies ────────────────────────────────────────────────────────────────

function saved(v: number): string {
  const n = Math.abs(v).toFixed(1);
  if (Math.abs(v) < 0.05) return 'As many goals as an average goalie';
  return v > 0 ? `${n} goals saved` : `${n} goals allowed above average`;
}

export function goalieEntries(rows: GoalieHotRow[]): RankEntry[] {
  return rows.map(g => ({
    rank: g.rank, playerId: g.playerId, name: g.name, team: g.team, pos: 'G', href: g.href, photo: mugshot(g.playerId),
    line: saved(g.goalsSaved),
    sub: join(g.seasonGoalsSaved != null && `Season: ${goalsSavedText(g.seasonGoalsSaved)}`, `${svPctText(g.svPct)} save %`, g.record),
  }));
}

