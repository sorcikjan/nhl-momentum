// The team page's small charts: result chips, the division race and the
// 32-team comparison bars. Plain SVG/markup, server-rendered.
import type { Ladder, RaceLine, ResultTile } from '@/lib/team-view';
import { ordinal } from '@/lib/team-view';

const MONO = { fontFamily: 'ui-monospace,monospace' } as const;
const RESULT_BG = { W: 'var(--rise)', L: '#ff4d6a', O: '#ffb000' } as const;

export function ResultChip({ r, small = false }: { r: ResultTile['result']; small?: boolean }) {
  const s = small ? 'h-[11px] w-[11px] text-[7px] leading-[11px]' : 'h-[15px] w-[15px] text-[9px] leading-[15px]';
  return <i className={`inline-block rounded-[3px] text-center font-extrabold not-italic ${s}`} style={{ background: RESULT_BG[r], color: '#0d0f14' }} title={r === 'O' ? 'overtime or shootout loss' : r === 'W' ? 'win' : 'loss'}>{r}</i>;
}

// Points after each game: the team orange and thick, the nearest rival
// light, the rest of the division grey; labels at the line ends.
export function RaceChart({ lines, w = 300, h = 150 }: { lines: RaceLine[]; w?: number; h?: number }) {
  if (!lines.length) return null;
  const maxG = Math.max(1, ...lines.map(l => l.points.length - 1));
  const maxP = Math.max(1, ...lines.map(l => l.points[l.points.length - 1]));
  const right = 46;
  const X = (g: number) => 6 + (g * (w - right - 6)) / maxG;
  const Y = (p: number) => h - 14 - (p * (h - 28)) / maxP;
  const order = [...lines].sort((a, b) => Number(a.me) - Number(b.me) || Number(a.rival) - Number(b.rival));
  // Labels: the team, its rival, the top and the bottom of the division.
  const ends = lines.map(l => l.points[l.points.length - 1]);
  const labelled = new Set(lines.filter(l => l.me || l.rival || l.points[l.points.length - 1] === Math.max(...ends) || l.points[l.points.length - 1] === Math.min(...ends)).map(l => l.abbrev));
  const labels = lines.filter(l => labelled.has(l.abbrev)).map(l => ({ l, y: Y(l.points[l.points.length - 1]) + 3 })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 10) labels[i].y = labels[i - 1].y + 10;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label="Division points after each game" style={{ display: 'block', overflow: 'visible' }}>
      <line x1="6" x2={w - right} y1={h - 14} y2={h - 14} stroke="var(--border)" />
      {order.map(l => (
        <polyline key={l.abbrev} points={l.points.map((p, g) => `${X(g).toFixed(1)},${Y(p).toFixed(1)}`).join(' ')} fill="none"
          stroke={l.me ? 'var(--heat)' : l.rival ? '#8a94a6' : '#323949'} strokeWidth={l.me ? 3 : l.rival ? 1.8 : 1.4} strokeLinejoin="round" />
      ))}
      {labels.map(({ l, y }) => (
        <text key={l.abbrev} x={X(l.points.length - 1) + 5} y={y} fontSize="9" fontWeight="800" fill={l.me ? '#ff8a4c' : l.rival ? '#c5ccd8' : '#5c6577'}>{l.abbrev} {l.points[l.points.length - 1]}</text>
      ))}
      <text x="6" y={h - 2} fontSize="9" fill="var(--text-muted)">game 1</text>
      <text x={w - right} y={h - 2} textAnchor="end" fontSize="9" fill="var(--text-muted)">game {maxG}</text>
    </svg>
  );
}

const fmt = (l: Ladder, v: number) => (l.format === 'pct' ? `${(v * 100).toFixed(1)}%` : v.toFixed(2));

// All 32 teams from best to worst, this team in orange with its value.
export function LeagueBars({ l }: { l: Ladder }) {
  const lo = Math.min(...l.values), hi = Math.max(...l.values);
  const best = l.values[0], worst = l.values[l.values.length - 1];
  const height = (v: number) => 12 + 88 * (hi === lo ? 1 : Math.abs(v - worst) / Math.abs(best - worst));
  return (
    <div className="mt-3 first:mt-0 lg:mt-6">
      <div className="flex justify-between text-xs lg:text-sm">
        <b className="font-extrabold" style={{ color: 'var(--text-bright)' }}>{l.label}</b>
        <span className="font-extrabold" style={{ color: '#ff8a4c' }}>{ordinal(l.rank)} of {l.values.length}</span>
      </div>
      <div className="mt-4 flex h-10 items-end gap-[2px] lg:h-14 lg:gap-1" role="img" aria-label={`${l.label}: ${fmt(l, l.values[l.myIndex])}, ${ordinal(l.rank)} of ${l.values.length}`}>
        {l.values.map((v, i) => (
          <i key={i} className="relative block flex-1 rounded-t-sm" style={{ height: `${height(v).toFixed(0)}%`, background: i === l.myIndex ? 'var(--heat)' : 'var(--border)' }}>
            {i === l.myIndex && <em className="absolute bottom-full left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-extrabold not-italic lg:text-xs" style={{ color: '#ff8a4c' }}>{fmt(l, v)}</em>}
          </i>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[9px] lg:text-xs" style={{ color: 'var(--text-muted)' }}>
        <span>best</span><span>league avg {fmt(l, l.avg)}</span><span>worst</span>
      </div>
    </div>
  );
}

export const monoLabel = MONO;
