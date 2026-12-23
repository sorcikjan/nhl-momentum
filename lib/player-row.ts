// One row shape for every player list on the homepage — Heat leaders, heating
// up, cooling off, goalies, rookies — so they all read the same way:
// mark · photo · name / team · pos · last-5 line · chip · number.
import { heatMinText, minText, ppmToHeat } from '@/lib/heat';
import { playerUrl } from '@/lib/urls';
import { goalsSavedText, type GoalieHotRow } from '@/lib/goalie-hot-view';
import type { Ranks } from '@/lib/ranks';

export type RowTone = 'rise' | 'cold' | 'muted';
export type PlayerRowData = {
  playerId: number; href: string; name: string; photo: string | null; team: string;
  mark: string; markTone: RowTone | null;
  pos: string;
  l5: string;
  chip: { text: string; tone: RowTone } | null;
  value: string;
  // Heat colours the number (shown as minutes per point, "12 min"); null = not
  // a Heat number (goalie SV%).
  valueHeat: number | null;
  // Small line under the number ("per point").
  valueSub?: string | null;
  // Optional second line: where he stands in the whole league (nation pages).
  league?: string | null;
  // His season in the same unit as value ("21 min"), for the ranking boards.
  seasonValue?: string | null;
  // Points in the last five games (skaters).
  points?: number;
  // Why he ranks where he does, one sentence (Heat board).
  why?: string;
  // Places in the rankings: the rings around the photo (a numeric mark that
  // repeats the place is then left out).
  ranks?: Ranks;
};

const POS: Record<string, string> = { C: 'C', L: 'LW', R: 'RW', D: 'D', G: 'G' };
export const posLabel = (code: string | null | undefined) => POS[code ?? ''] ?? code ?? '';

export function pacePct(momentumPpm: number | null | undefined, seasonPpm: number | null | undefined): number | null {
  const sea = Number(seasonPpm ?? 0);
  return sea > 0 ? Math.round(((Number(momentumPpm ?? 0) - sea) / sea) * 100) : null;
}

// Heat from a number we only have as Heat (nations, recaps).
export const PER_POINT = 'per point';
export const heatValue = (heat: number | null) => heatMinText(heat);

export const l5Line = (goals: number, assists: number) => `L5 ${goals}G ${assists}A`;

// W–L–OTL from last-5 decisions ('W', 'L', 'O').
export function record(decisions: string[]): string {
  const n = (d: string) => decisions.filter(x => x === d).length;
  return `${n('W')}–${n('L')}–${n('O')}`;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
// A player_metric_snapshots row with players(...) joined (fetchRankings).
export function skaterRow(s: any, mark: string, kind: 'rank' | 'up' | 'cool'): PlayerRowData {
  const p = s.players ?? {};
  const heat = ppmToHeat(s.momentum_ppm);
  const pace = pacePct(s.momentum_ppm, s.season_ppm);
  const line = l5Line(s.momentum_goals ?? 0, s.momentum_assists ?? 0);
  return {
    playerId: s.player_id,
    href: playerUrl(s.player_id, p.first_name ?? '', p.last_name ?? ''),
    name: `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim(),
    photo: p.headshot_url ?? null,
    team: p.teams?.abbrev ?? '',
    mark, markTone: kind === 'up' ? 'rise' : kind === 'cool' ? 'cold' : null,
    pos: posLabel(p.position_code),
    // Cooling off: where they fell from.
    l5: kind === 'cool' ? `${line} · season ${minText(s.season_ppm)}` : line,
    chip: pace == null ? null : { text: `${pace > 0 ? '+' : pace < 0 ? '−' : ''}${Math.abs(pace)}%`, tone: kind === 'cool' ? 'cold' : pace > 0 ? 'rise' : 'muted' },
    value: minText(s.momentum_ppm),
    valueHeat: heat, valueSub: PER_POINT,
    seasonValue: Number(s.season_ppm ?? 0) > 0 ? minText(s.season_ppm) : null,
    points: (s.momentum_goals ?? 0) + (s.momentum_assists ?? 0),
  };
}

// fetchGoalieRankings() row: ranked by save % over the last five starts.
export function goalieRow(g: any, rank: number): PlayerRowData {
  return {
    playerId: g.id,
    href: playerUrl(g.id, g.first_name ?? '', g.last_name ?? ''),
    name: `${g.first_name ?? ''} ${g.last_name ?? ''}`.trim(),
    photo: g.headshot_url ?? null,
    team: g.teams?.abbrev ?? '',
    mark: String(rank), markTone: null,
    pos: 'G',
    l5: `L${g.gamesPlayed ?? 5} ${record(g.decisions ?? [])}`,
    chip: g.avgGAA != null ? { text: `${Number(g.avgGAA).toFixed(2)} GAA`, tone: 'muted' } : null,
    value: Number(g.avgSavePct ?? 0).toFixed(3).replace(/^0/, ''),
    valueHeat: null,
  };
}

// /hot/goalies row (fetchGoalieHot): ranked by goals saved against an average
// goalie, the same order as the goalie ranking page.
export function goalieHotRow(g: GoalieHotRow): PlayerRowData {
  return {
    playerId: g.playerId, href: g.href, name: g.name,
    photo: `https://assets.nhle.com/mugs/nhl/latest/${g.playerId}.png`,
    team: g.team, mark: String(g.rank), markTone: null, pos: 'G',
    l5: `L${g.starts} ${g.record}`,
    chip: null,
    value: goalsSavedText(g.goalsSaved), valueHeat: null, valueSub: 'goals saved',
    ranks: { goalies: g.rank },
  };
}

// fetchNewcomerWatch() row: ranked by Heat.
export function rookieRow(r: any, rank: number): PlayerRowData {
  const p = r.players ?? {};
  const heat = ppmToHeat(r.momentum_ppm);
  return {
    playerId: r.player_id,
    href: playerUrl(r.player_id, p.first_name ?? '', p.last_name ?? ''),
    name: `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim(),
    photo: p.headshot_url ?? null,
    team: p.teams?.abbrev ?? '',
    mark: String(rank), markTone: null,
    pos: posLabel(p.position_code),
    l5: l5Line(r.momentum_goals ?? 0, r.momentum_assists ?? 0),
    chip: null,
    value: minText(r.momentum_ppm),
    valueHeat: heat, valueSub: PER_POINT,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */
