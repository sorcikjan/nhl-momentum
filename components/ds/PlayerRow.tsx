import Link from 'next/link';
import { heatColor } from '@/lib/heat';
import type { PlayerRowData, RowTone } from '@/lib/player-row';
import { RankRing } from '@/components/ranking/RankRing';
import { shownRanks } from '@/lib/ranks';

const MONO = { fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' } as const;
const TONE: Record<RowTone, string> = { rise: 'var(--rise)', cold: 'var(--cold)', muted: 'var(--text)' };

// The one player row for every list: mark · photo · name / team · pos · last 5 ·
// chip · number. Heat (minutes per point) takes the Heat colour; others (goalie SV%) are cold blue.
// `dense`: a line inside a shared card (compact homepage, 2026-12-21), no box
// of its own and a smaller photo; the list draws the dividers.
export function PlayerRow({ r, dense = false }: { r: PlayerRowData; dense?: boolean }) {
  const ringed = shownRanks(r.ranks).length > 0;
  // The ring carries his place: a mark that only repeats a number goes.
  const mark = ringed && /^\d+$/.test(r.mark) ? null : r.mark;
  return (
    <Link
      href={r.href}
      className={dense
        ? 'flex min-h-[48px] items-center gap-2.5 px-3 py-1.5 transition-colors hover:bg-[var(--bg-hover)] lg:gap-3 lg:px-3.5'
        : 'flex min-h-[52px] items-center gap-2.5 rounded-xl border px-3 py-2 transition-colors hover:bg-[var(--bg-hover)] lg:gap-3 lg:px-3.5'}
      style={dense ? undefined : { background: 'var(--bg-card)', borderColor: 'var(--border-soft)' }}
    >
      {mark != null && <span className="w-4 shrink-0 text-xs font-bold" style={{ ...MONO, color: r.markTone ? TONE[r.markTone] : 'var(--text-muted)' }}>{mark}</span>}
      <RankRing src={r.photo} name={r.name} team={r.team} size={dense ? 34 : 42} ranks={r.ranks} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-bold" style={{ color: 'var(--text-bright)' }}>{r.name}</span>
        <span className="truncate text-xs" style={{ color: 'var(--text)' }}>
          {r.team} · {r.pos} · <span style={{ ...MONO, color: 'var(--text-bright)', opacity: 0.8 }}>{r.l5}</span>
        </span>
        {r.league && <span className="truncate text-[11px]" style={{ ...MONO, color: 'var(--text-muted)' }}>{r.league}</span>}
      </span>
      {r.chip && (
        <span
          className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold lg:text-[11px]"
          style={{ ...MONO, color: TONE[r.chip.tone], background: `color-mix(in srgb, ${TONE[r.chip.tone]} 12%, transparent)` }}
        >
          {r.chip.text}
        </span>
      )}
      <span className="flex min-w-[30px] shrink-0 flex-col items-end">
        <span
          className="whitespace-nowrap text-lg font-extrabold leading-tight tabular-nums lg:text-xl"
          style={{ color: r.valueHeat == null ? 'var(--cold)' : heatColor(r.valueHeat) }}
        >
          {r.value}
        </span>
        {r.valueSub && r.value !== '—' && <span className="text-[10px] leading-none" style={{ color: 'var(--text-muted)' }}>{r.valueSub}</span>}
      </span>
    </Link>
  );
}

export function PlayerList({ rows, empty = 'Not enough games yet.', dense = false }: { rows: PlayerRowData[]; empty?: string; dense?: boolean }) {
  if (!rows.length) return <p className="px-3 py-3 text-sm" style={{ color: 'var(--text-muted)' }}>{empty}</p>;
  if (dense) {
    return (
      <div className="flex flex-col divide-y" style={{ borderColor: 'var(--border-soft)' }}>
        {rows.map(r => <div key={r.playerId} style={{ borderColor: 'var(--border-soft)' }}><PlayerRow r={r} dense /></div>)}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {rows.map(r => <PlayerRow key={r.playerId} r={r} />)}
    </div>
  );
}

// A dense list in its own card, with an optional "all" link at the bottom.
export function PlayerCard({ rows, more }: { rows: PlayerRowData[]; more?: { href: string; label: string } }) {
  return (
    <div className="overflow-hidden rounded-2xl border" style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}>
      <PlayerList rows={rows} dense />
      {more && <MoreLink {...more} />}
    </div>
  );
}

export function MoreLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="flex min-h-[44px] items-center justify-center border-t text-[12px] font-bold uppercase transition-colors hover:bg-[var(--bg-hover)]"
      style={{ ...MONO, borderColor: 'var(--border-soft)', color: 'var(--heat)', letterSpacing: 0.5 }}>
      {label} →
    </Link>
  );
}

// The one right-slot link of a SectionHeading.
export function SectionLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-[11px] font-semibold uppercase" style={{ ...MONO, color: 'var(--heat)', letterSpacing: 0.5 }}>
      {children} →
    </Link>
  );
}
