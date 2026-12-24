import Link from 'next/link';
import { img } from '@/lib/img';
import HeatBadge from '@/components/ui/HeatBadge';

const MEDAL_LABEL = { 1: '★1', 2: '★2', 3: '★3' } as const;
const MEDAL_COLOR = { 1: 'var(--heat)', 2: '#c9a961', 3: 'var(--silver)' } as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function ThreeStarsRow({ stars, heatByPlayerId, hrefByPlayerId }: { stars: any[]; heatByPlayerId?: Map<number, number>; hrefByPlayerId?: Map<number, string> }) {
  if (!stars.length) return null;
  return (
    <div>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {stars.map((star) => {
          const medal = (star.star as 1 | 2 | 3) ?? 3;
          const heat = heatByPlayerId?.get(star.playerId) ?? null;
          const statLine = star.position === 'G'
            ? `${star.savePctg !== undefined ? (star.savePctg * 100).toFixed(1) + '% SV%' : '—'}`
            : `${star.goals ?? 0} G · ${star.assists ?? 0} A`;
          return (
            <Link
              key={star.star}
              href={star.playerId ? hrefByPlayerId?.get(star.playerId) ?? `/players/${star.playerId}` : '#'}
              className="hover:opacity-80 transition-opacity relative"
              style={{
                background: 'var(--bg-card)',
                border: `1px solid ${medal === 1 ? 'rgba(255,90,36,0.35)' : 'var(--border)'}`,
                borderRadius: 12,
                padding: '10px 8px',
                textAlign: 'center',
                minWidth: 0,
                boxShadow: medal === 1 ? '0 0 16px rgba(255,90,36,0.12)' : 'none',
                display: 'block',
              }}
            >
              {/* Star medal — top right */}
              <div
                className="font-sans font-black absolute"
                style={{
                  top: 8, right: 8,
                  fontSize: 15,
                  color: MEDAL_COLOR[medal],
                  opacity: 0.85,
                  lineHeight: 1,
                }}
              >
                {MEDAL_LABEL[medal]}
              </div>

              {/* Team logo or headshot */}
              {star.headshot ? (
                <img src={img(star.headshot, 48)} alt={star.name?.default ?? ''} className="mx-auto mb-1.5 h-11 w-11 rounded-full object-cover" />
              ) : (
                <div className="mx-auto mb-1.5 flex h-11 w-11 items-center justify-center rounded-full text-xs font-bold" style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}>
                  {(star.name?.default ?? '?')[0]}
                </div>
              )}

              {/* Name */}
              <div
                className="mb-0.5 truncate font-sans font-extrabold leading-tight"
                style={{ fontSize: 13, color: 'var(--text-bright)', letterSpacing: '-0.01em' }}
              >
                {star.name?.default ?? ''}
              </div>

              {/* Stat line */}
              <div className="mb-1.5 font-mono" style={{ fontSize: 10, color: 'var(--text)', letterSpacing: '0.02em' }}>
                {statLine}
              </div>

              {/* Heat badge */}
              {heat !== null && (
                <div className="flex items-center justify-center gap-1.5">
                  <HeatBadge heat={heat} size="sm" />
                </div>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
