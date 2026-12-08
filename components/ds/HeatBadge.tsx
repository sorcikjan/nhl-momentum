import { heatColor, heatMinText, minText } from '@/lib/heat';

const MONO = 'var(--font-geist-mono), ui-monospace, monospace';

// Heat in a tinted pill (design games-list HeatPill): coloured by Heat, showing
// minutes per point ("12 min", lib/heat.ts). Pass ppm for the exact value.
// `null` = no data.
export function HeatPill({ heat, ppm, size = 'md' }: { heat: number | null; ppm?: number | null; size?: 'sm' | 'md' }) {
  if (heat == null) {
    return (
      <span className="font-extrabold" style={{ fontFamily: MONO, fontSize: size === 'sm' ? 11 : 13, color: 'var(--text-muted)' }}>
        —
      </span>
    );
  }
  const c = heatColor(heat);
  return (
    <span
      className="inline-block rounded font-extrabold"
      style={{
        fontFamily: MONO,
        fontSize: size === 'sm' ? 11 : 13,
        color: c,
        padding: '3px 8px',
        background: `${c}1c`,
        border: `1px solid ${c}55`,
        whiteSpace: 'nowrap',
      }}
    >
      {ppm !== undefined ? minText(ppm) : heatMinText(heat)}
    </span>
  );
}

// Conic ring filled by Heat, with minutes per point inside (design player
// hero "HEAT · L5" dial): "12" over "min / point".
export function HeatDial({ heat, ppm, size = 80 }: { heat: number | null; ppm?: number | null; size?: number }) {
  const c = heat == null ? 'var(--text-muted)' : heatColor(heat);
  const pct = heat ?? 0;
  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        background: `conic-gradient(${c} ${pct}%, var(--border-soft) 0)`,
      }}
    >
      <div
        className="absolute flex items-center justify-center"
        style={{ inset: Math.round(size * 0.075), borderRadius: size / 2, background: 'var(--bg-card)' }}
      >
        <span className="flex flex-col items-center leading-none">
          <span className="font-extrabold" style={{ fontFamily: MONO, fontSize: Math.round(size * 0.3), color: c }}>
            {ppm !== undefined ? minText(ppm, '') : heatMinText(heat, '')}
          </span>
          <span className="mt-1 font-semibold" style={{ fontSize: Math.max(9, Math.round(size * 0.1)), color: 'var(--text-muted)' }}>min / point</span>
        </span>
      </div>
    </div>
  );
}
