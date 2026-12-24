import type { StatBar } from '@/lib/game-timeline';
import { AWAY_COLOR, HOME_COLOR } from './GameTimeline';

// Team stats of a finished game as two-sided bars, each with its comparison
// line (game page v2). Away left, home right, as in the score.
export default function StatBars({ bars, away, home }: { bars: StatBar[]; away: string; home: string }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-between text-[11px] font-bold" style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' }}>
        <span style={{ color: AWAY_COLOR }}>{away}</span><span style={{ color: HOME_COLOR }}>{home}</span>
      </div>
      {bars.map(b => {
        const total = b.away + b.home;
        const a = total ? (b.away / total) * 100 : 50;
        return (
          <div key={b.label}>
            <div className="mb-1 text-center text-xs" style={{ color: 'var(--text-muted)' }}>{b.label}</div>
            <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2">
              <span className="text-sm font-extrabold tabular-nums" style={{ color: 'var(--text-bright)' }}>{b.awayText}</span>
              <div className="flex h-2 gap-0.5" aria-hidden>
                <i className="block h-2 rounded-l" style={{ width: `${a}%`, background: AWAY_COLOR }} />
                <i className="block h-2 rounded-r" style={{ width: `${100 - a}%`, background: HOME_COLOR }} />
              </div>
              <span className="text-right text-sm font-extrabold tabular-nums" style={{ color: 'var(--text-bright)' }}>{b.homeText}</span>
            </div>
            {b.context && <p className="mt-1 text-center text-xs" style={{ color: 'var(--text-muted)' }}>{b.context}</p>}
          </div>
        );
      })}
    </div>
  );
}
