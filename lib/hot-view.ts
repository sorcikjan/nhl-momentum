// The Heat Index page (/hot): built for someone who lands here from a search
// and needs to get it in seconds — what Heat is, who leads, who's rising or
// falling, who's hot on their team — with the same rows as the homepage.
import { heatLeader, type HeatLeader } from '@/lib/home';
import { skaterRow, type PlayerRowData } from '@/lib/player-row';
import { pacePct } from '@/lib/player-row';
import { ranksOf, type RankMaps } from '@/lib/rank-maps';
import { newestCalculatedAt, updatedStamp, whyLine } from '@/lib/hot-why';

export type TeamHot = { team: string; teamName: string; row: PlayerRowData };
export type HotView = {
  // `why`: one sentence on why he is up there (lib/hot-why.ts).
  leader: (HeatLeader & { why?: string }) | null; top: PlayerRowData[]; more: PlayerRowData[];
  // "Updated Tue 6:40 AM ET", from the newest snapshot in the list.
  updated?: string | null;
  heatingUp: PlayerRowData[]; coolingOff: PlayerRowData[]; teams: TeamHot[];
};

/* eslint-disable @typescript-eslint/no-explicit-any */
// `defense`: places in the defense ranking, for the second ring on each photo.
export function hotView(r: { momentumLeaders?: { skaters?: any[] }; breakoutWatch?: any[]; coolingWatch?: any[]; hottestByTeam?: any[]; heatRankByPlayer?: Record<number, number> } | null, defense?: Record<number, number>): HotView {
  const leaders = r?.momentumLeaders?.skaters ?? [];
  const maps: RankMaps = { attack: r?.heatRankByPlayer, defense };
  const row = (s: any, mark: string, kind: 'rank' | 'up' | 'cool'): PlayerRowData => ({ ...skaterRow(s, mark, kind), ranks: ranksOf(s.player_id, maps) });
  const shown = new Set(leaders.slice(0, 10).map(s => s.player_id));
  const ranked = (s: any, i: number): PlayerRowData => ({ ...row(s, String(i), 'rank'), why: whyLine(s) });
  return {
    leader: leaders[0] ? { ...heatLeader(leaders[0]), ranks: ranksOf(leaders[0].player_id, maps), why: whyLine(leaders[0]) } : null,
    top: leaders.slice(1, 10).map((s, i) => ranked(s, i + 2)),
    more: leaders.slice(10, 50).map((s, i) => ranked(s, i + 11)),
    updated: updatedStamp(newestCalculatedAt(leaders.slice(0, 50))),
    // New names only: not the ones already in the top ten.
    heatingUp: (r?.breakoutWatch ?? []).filter(s => !shown.has(s.player_id) && (pacePct(s.momentum_ppm, s.season_ppm) ?? 0) > 0).slice(0, 10).map(s => row(s, '↑', 'up')),
    coolingOff: (r?.coolingWatch ?? []).slice(0, 10).map(s => row(s, '↓', 'cool')),
    teams: (r?.hottestByTeam ?? []).map(s => ({ team: s.players?.teams?.abbrev ?? '', teamName: s.players?.teams?.name ?? '', row: skaterRow(s, '', 'rank') })),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */
