// One plain sentence under each Heat row: why he is up there (competitor
// analysis 2026-12-22, prototype "hot filters, why lines"). Built only from
// the snapshot the ranking already has, so no extra database reads. The first
// rule that fits wins, strongest story first.
import { minutesPerPoint } from './heat';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type WhyInput = {
  momentum_games?: number | null; momentum_goals?: number | null; momentum_assists?: number | null;
  momentum_ppm?: number | null; season_ppm?: number | null;
  momentum_toi_sec?: number | null; season_toi_sec?: number | null;
  season_games?: number | null; season_goals?: number | null;
  momentum_shooting_pct?: number | null; season_shooting_pct?: number | null;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const n0 = (v: number | null | undefined) => Number(v ?? 0);

export function whyLine(s: WhyInput): string {
  const gp = n0(s.momentum_games);
  const g = n0(s.momentum_goals);
  const a = n0(s.momentum_assists);
  const pts = g + a;
  if (gp <= 0) return '';
  const inN = `in ${gp === 5 ? '5' : gp} games`;

  // A goal streak, set against what he scored before it.
  const seasonGp = n0(s.season_games);
  const before = n0(s.season_goals) - g;
  const gpBefore = seasonGp - gp;
  if (g >= 4) {
    return gpBefore >= 5
      ? `${plural(g, 'goal')} ${inN}; he had ${before} in his ${gpBefore} before.`
      : `${plural(g, 'goal')} ${inN}.`;
  }

  // More ice: the coach trusts him more.
  const toiNow = gp ? n0(s.momentum_toi_sec) / gp / 60 : 0;
  const toiSeason = seasonGp ? n0(s.season_toi_sec) / seasonGp / 60 : 0;
  if (toiSeason > 0 && toiNow - toiSeason >= 2) {
    return `Playing ${Math.round(toiNow)} min a game, ${Math.round(toiNow - toiSeason)} more than his season average.`;
  }

  // Scoring twice as often as his season.
  const now = minutesPerPoint(s.momentum_ppm);
  const season = minutesPerPoint(s.season_ppm);
  if (now != null && season != null && season / now >= 2) {
    const x = (season / now).toFixed(1).replace(/\.0$/, '');
    return `Scoring ${x}× as often as over his season, when he needed ${Math.round(season)} min a point.`;
  }

  if (a >= 5) return `${plural(a, 'assist')} ${inN}: he is setting up the goals.`;

  // Finishing well above his season (could be luck: said plainly).
  const shNow = n0(s.momentum_shooting_pct) * 100;
  const shSeason = n0(s.season_shooting_pct) * 100;
  if (g >= 2 && shSeason > 0 && shNow - shSeason >= 10) {
    return `Scoring on ${Math.round(shNow)}% of his shots, his season is ${Math.round(shSeason)}%.`;
  }

  if (now != null && season != null && season > now) {
    return `${plural(pts, 'point')} ${inN}, faster than his season pace of one every ${Math.round(season)} min.`;
  }
  return `${plural(pts, 'point')} ${inN}: ${plural(g, 'goal')}, ${plural(a, 'assist')}.`;
}

// "Updated Tue 6:40 AM ET": when the newest number on the page was computed.
export function updatedStamp(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const day = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/New_York' });
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
  return `Updated ${day} ${time} ET`;
}

export function newestCalculatedAt(rows: any[]): string | null {
  let best: string | null = null;
  for (const r of rows) if (r?.calculated_at && (!best || r.calculated_at > best)) best = r.calculated_at;
  return best;
}
/* eslint-enable @typescript-eslint/no-explicit-any */
