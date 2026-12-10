import { Headshot } from '@/components/ds/Headshot';
import { RANK_KINDS, ordinal } from '@/lib/ranking-board';
import { shownRanks, type Ranks } from '@/lib/ranks';

// A player's photo in the rings of his rankings (prototype "prstenec s
// pořadím", agreed 2026-12-10): the ring's colour is the ranking (orange
// attack, blue defense, purple goalies), the number on it his place. In two
// rankings he gets two concentric rings, attack outside. Top 3 glow, top 10 a
// full ring, 11–100 a thin quiet one, past 100 no ring — just the photo.
// `bg` is the surface behind it: the gaps between the rings take its colour.

const tierOf = (rank: number) => (rank <= 3 ? 'top' : rank <= 10 ? 'full' : 'quiet');

function scale(size: number) {
  if (size >= 120) return { thick: 5, quiet: 2.5, gap: 4, pill: 30, font: 17, inset: -2 };
  if (size >= 90) return { thick: 4, quiet: 2, gap: 3, pill: 24, font: 14, inset: -2 };
  if (size >= 40) return { thick: 3, quiet: 1.5, gap: 2, pill: 18, font: 11, inset: -4 };
  return { thick: 2, quiet: 1.5, gap: 1.5, pill: 14, font: 9, inset: -5 };
}

export function rankRingLabel(ranks: Ranks | null | undefined): string {
  return shownRanks(ranks).map(r => `${ordinal(r.rank)} in ${RANK_KINDS[r.kind].label.toLowerCase()}`).join(', ');
}

export function RankRing({ src, name, team, size, ranks, bg = 'var(--bg-card)' }: {
  src: string | null | undefined; name: string; team?: string; size: number; ranks?: Ranks | null; bg?: string;
}) {
  const live = shownRanks(ranks);
  if (!live.length) return <Headshot src={src} name={name} team={team} size={size} />;
  const s = scale(size);
  // Rings from the photo outwards: the last in `live` is the innermost.
  let r = 0;
  const shadows: string[] = [];
  for (const x of [...live].reverse()) {
    const c = RANK_KINDS[x.kind].color;
    const quiet = tierOf(x.rank) === 'quiet';
    r += s.gap; shadows.push(`0 0 0 ${r}px ${bg}`);
    r += quiet ? s.quiet : s.thick; shadows.push(`0 0 0 ${r}px ${quiet ? `${c}73` : c}`);
  }
  const best = [...live].sort((a, b) => a.rank - b.rank)[0];
  if (tierOf(best.rank) === 'top') shadows.push(`0 0 ${Math.round(size / 5)}px ${Math.round(r + 1)}px ${RANK_KINDS[best.kind].color}55`);
  const photo = Math.round(size - 2 * r);
  // Attack (or goalies) on the right, defense on the left.
  const pills = live.map(x => ({ ...x, side: live.length === 2 && x.kind === 'defense' ? 'left' : 'right' }));
  const label = rankRingLabel(ranks);
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} title={label}>
      <span className="inline-flex rounded-full" style={{ boxShadow: shadows.join(', ') }}>
        <Headshot src={src} name={name} team={team} size={photo} />
      </span>
      <span className="sr-only">{label}</span>
      {pills.map(x => {
        const c = RANK_KINDS[x.kind].color;
        const quiet = tierOf(x.rank) === 'quiet';
        return (
          <span key={x.kind} aria-hidden="true" data-rank-pill={x.kind}
            className="absolute inline-flex items-center justify-center rounded-full font-bold tabular-nums leading-none"
            style={{
              bottom: s.inset, [x.side]: s.inset, minWidth: s.pill, height: s.pill, padding: `0 ${Math.round(s.pill / 5)}px`,
              fontFamily: 'var(--font-geist-mono), ui-monospace, monospace', fontSize: s.font,
              border: `2px solid ${bg}`, background: quiet ? 'var(--bg-raised)' : c, color: quiet ? c : '#0a0b0f',
            }}>
            {x.rank}
          </span>
        );
      })}
    </span>
  );
}
