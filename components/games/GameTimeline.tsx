import type { Timeline } from '@/lib/game-timeline';

// Every goal of a finished game on one line: the score difference after each
// goal, drawn as steps over the game's minutes (game page v2, 2026-12-24).
// Each dot links to the goal's clip on NHL.com; power-play goals are ringed.
export const AWAY_COLOR = '#3d8bff';
export const HOME_COLOR = '#e8384f';
const PP_RING = '#ffb000';

// Team labels sit on their own rows (top, under the plot), period labels last.
const W = 360, H = 206, X0 = 14, X1 = 346, TOP = 24, BOTTOM = 166;

export default function GameTimeline({ timeline, away, home }: { timeline: Timeline; away: string; home: string }) {
  const { goals, periods } = timeline;
  const end = periods > 3 ? 65 : 60;
  const x = (m: number) => X0 + (Math.min(m, end) / end) * (X1 - X0);
  const diffs = goals.map(g => g.away - g.home);
  const top = Math.max(1, ...diffs), bottom = Math.min(-1, ...diffs);
  const step = (BOTTOM - TOP) / (top - bottom);
  const y = (d: number) => TOP + (top - d) * step;

  let pts = `${x(0)},${y(0)}`;
  let prev = 0;
  for (const g of goals) {
    const d = g.away - g.home;
    pts += ` ${x(g.minute).toFixed(1)},${y(prev).toFixed(1)} ${x(g.minute).toFixed(1)},${y(d).toFixed(1)}`;
    prev = d;
  }
  pts += ` ${x(end)},${y(prev)}`;
  const breaks = periods > 3 ? [20, 40, 60] : [20, 40];
  const labels = [['1st', 10], ['2nd', 30], ['3rd', 50], ...(periods > 3 ? [['OT', 62.5]] : [])] as [string, number][];
  const ppCount = goals.filter(g => g.strength === 'pp').length;

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full max-w-[480px]" role="img"
        aria-label={`Score difference after each of the ${goals.length} goals: ${goals.map(g => `${g.when} ${g.side === 'away' ? away : home} ${g.away}–${g.home}`).join(', ')}`}>
        <line x1={X0} x2={X1} y1={y(0)} y2={y(0)} stroke="#2c3346" />
        {breaks.map(m => <line key={m} x1={x(m)} x2={x(m)} y1={TOP - 8} y2={BOTTOM + 4} stroke="#232838" strokeDasharray="3 3" />)}
        {labels.map(([t, m]) => <text key={t} x={x(m)} y={H - 4} fill="#8a93a6" fontSize="10" textAnchor="middle" fontFamily="ui-monospace, monospace">{t}</text>)}
        <text x={X0 + 2} y={12} fill={AWAY_COLOR} fontSize="10" fontFamily="ui-monospace, monospace">{away} ahead</text>
        <text x={X0 + 2} y={BOTTOM + 18} fill={HOME_COLOR} fontSize="10" fontFamily="ui-monospace, monospace">{home} ahead</text>
        <polyline fill="none" stroke="#f2efe9" strokeWidth="2" points={pts} />
        {goals.map((g, i) => {
          const dot = (
            <circle cx={x(g.minute)} cy={y(g.away - g.home)} r="5" fill={g.side === 'away' ? AWAY_COLOR : HOME_COLOR}
              stroke={g.strength === 'pp' ? PP_RING : '#0b0d12'} strokeWidth="2">
              <title>{`${g.when} · ${g.scorer}${g.strength === 'pp' ? ' (power play)' : g.strength === 'sh' ? ' (shorthanded)' : ''} · ${away} ${g.away}–${g.home} ${home}`}</title>
            </circle>
          );
          // Hit area bigger than the dot; the clip opens on NHL.com.
          return g.href
            ? <a key={i} href={g.href} target="_blank" rel="noopener noreferrer">{dot}<circle cx={x(g.minute)} cy={y(g.away - g.home)} r="12" fill="transparent" /></a>
            : <g key={i}>{dot}</g>;
        })}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-[-1px]" style={{ background: AWAY_COLOR }} />{away} goal</span>
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-[-1px]" style={{ background: HOME_COLOR }} />{home} goal</span>
        {ppCount > 0 && <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-[-1px]" style={{ border: `2px solid ${PP_RING}` }} />power play</span>}
        <span>Tap a dot for the clip.</span>
      </figcaption>
    </figure>
  );
}
