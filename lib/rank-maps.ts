// Server only: the defense places from the store. The pure helpers are in
// lib/ranks.ts (client bundles import those).
import { cache } from 'react';
import { readDefense } from './defense-store';
import { BADGE_MAX } from './ranking-board';
export { ranksOf, shownRanks, type RankMaps, type Ranks } from './ranks';

// player id → place in the defense ranking (top 100), from the one ops_state
// row the pipeline writes. Empty when the store can't be read: the rings then
// show attack only, never an error. Deduplicated within one render.
export const fetchDefenseRanks = cache(async (): Promise<Record<number, number>> => {
  const saved = await readDefense().catch(() => null);
  if (!saved || saved === 'unreachable') return {};
  return Object.fromEntries(saved.view.rows.filter(r => r.rank <= BADGE_MAX).map(r => [r.playerId, r.rank]));
});
