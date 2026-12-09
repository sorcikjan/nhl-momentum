import { heatMinText } from '@/lib/heat';
import { RANK_KINDS, badgeTier, ordinal, type RankKind } from '@/lib/ranking-board';

// The ranking's icon: flame = attack, shield = defense, mask = goalies.
export function RankIcon({ kind, size = 18, color = 'currentColor', stroke = 2 }: { kind: RankKind; size?: number; color?: string; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === 'attack' && <path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5.5 1-8.5z" />}
      {kind === 'defense' && <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" />}
      {kind === 'goalies' && <><path d="M5 5c2-1.5 4.5-2 7-2s5 .5 7 2v7c0 4.5-3 8-7 9-4-1-7-4.5-7-9V5z" /><path d="M8 9h8M8 13h8M12 9v8" /></>}
    </svg>
  );
}

// A player's place in one ranking: his rank in a ring of the ranking's colour.
// Top 3 glow, top 10 a full ring, 11–100 a quiet ring, below 100 no ring.
export function RankBadge({ kind, rank, size = 52 }: { kind: RankKind; rank: number; size?: number }) {
  const c = RANK_KINDS[kind].color;
  const tier = badgeTier(rank);
  const border = tier === 'none' ? `2px solid var(--border)` : `${Math.max(2, Math.round(size / (tier === 'top' ? 13 : 26)))}px solid ${tier === 'top' ? c : `${c}88`}`;
  return (
    <span
      role="img"
      aria-label={`${ordinal(rank)} in ${RANK_KINDS[kind].label.toLowerCase()}`}
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold tabular-nums"
      style={{
        width: size, height: size, border, background: 'var(--bg)',
        boxShadow: rank <= 3 ? `0 0 0 ${Math.round(size / 14)}px ${c}22, 0 0 ${Math.round(size / 2)}px ${c}55` : undefined,
        fontFamily: 'var(--font-geist-mono), ui-monospace, monospace',
        fontSize: Math.round(size * (rank >= 100 ? 0.3 : 0.38)),
        color: tier === 'none' ? 'var(--text-muted)' : 'var(--text-bright)',
      }}
    >
      {rank}
    </span>
  );
}

// A skater's place in Heat next to his name (game cards, key players): the
// small ring of the Heat ranking; past 100th, only his minutes per point, quiet.
export function HeatRank({ rank, heat, size = 24 }: { rank?: number | null; heat: number | null; size?: number }) {
  if (rank) return <span title={`${ordinal(rank)} in Heat (last 5 games)`} className="inline-flex shrink-0"><RankBadge kind="attack" rank={rank} size={size} /></span>;
  if (heat == null) return null;
  return (
    <span className="shrink-0 text-[11px]" style={{ fontFamily: 'var(--font-geist-mono), ui-monospace, monospace', color: 'var(--text-muted)' }} title="Minutes on ice per point, last 5 games">
      {heatMinText(heat)}
    </span>
  );
}
