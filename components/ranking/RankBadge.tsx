import type { RankKind } from '@/lib/ranking-board';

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
