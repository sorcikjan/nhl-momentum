// A player's places in the three short-term rankings, for the rank ring
// (components/ranking/RankRing). Only places up to BADGE_MAX are shown.
// Pure: safe in client bundles (the store read is in lib/rank-maps.ts).
import { BADGE_MAX, type RankKind } from './ranking-board';

export type Ranks = Partial<Record<RankKind, number | null>>;
export type RankMaps = Partial<Record<RankKind, Record<number, number> | null | undefined>>;

// The places a ring shows, outer ring first: attack, goalies, defense.
const ORDER: RankKind[] = ['attack', 'goalies', 'defense'];
export function shownRanks(ranks: Ranks | null | undefined): { kind: RankKind; rank: number }[] {
  if (!ranks) return [];
  return ORDER.flatMap(kind => {
    const rank = ranks[kind];
    return rank != null && rank >= 1 && rank <= BADGE_MAX ? [{ kind, rank }] : [];
  });
}

export function ranksOf(id: number, maps: RankMaps | null | undefined): Ranks | undefined {
  if (!maps) return undefined;
  const out: Ranks = {};
  for (const k of ORDER) { const r = maps[k]?.[id]; if (r != null) out[k] = r; }
  return Object.keys(out).length ? out : undefined;
}
