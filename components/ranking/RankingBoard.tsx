import Link from 'next/link';
import { BADGE_MAX, RANK_KINDS, ordinal, type RankEntry, type RankKind } from '@/lib/ranking-board';
import { RankIcon } from './RankBadge';
import { RankRing } from './RankRing';

// His place in this ranking on the ring, plus his other places when known.
const ringRanks = (kind: RankKind, e: RankEntry) => ({ ...e.ranks, [kind]: e.rank });

// One ranking (attack, defense or goalies), prototype 2026-12-08: the leader
// big, then one row per player — photo in the ring with his place (2026-12-10),
// one sentence and his season. Ten shown, the rest behind "Show more".
const SHOWN = 10;

// "Show 11th–50th"; a filtered list has gaps, so then "Show 7 more".
function moreLabel(hidden: RankEntry[]): string {
  const first = hidden[0].rank, last = hidden[hidden.length - 1].rank;
  return last - first + 1 === hidden.length ? `Show ${ordinal(first)}–${ordinal(last)}` : `Show ${hidden.length} more`;
}

function Leader({ kind, e, pool }: { kind: RankKind; e: RankEntry; pool?: number }) {
  return (
    <Link href={e.href} className="flex flex-col items-center gap-3 rounded-2xl border px-4 pb-5 pt-6 text-center transition-colors hover:bg-[var(--bg-hover)]"
      style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}>
      <RankRing src={e.photo} name={e.name} team={e.team} size={132} ranks={ringRanks(kind, e)} />
      <span className="flex flex-col gap-1">
        <span className="text-[22px] font-extrabold tracking-tight" style={{ color: 'var(--text-bright)' }}>{e.name}</span>
        <span className="text-[13px]" style={{ color: 'var(--text-muted)' }}>{e.team} · {e.pos}{e.l5 ? ` · ${e.l5}` : ''} · {pool ? `${ordinal(Math.max(1, e.rank))} of ${pool}` : `${ordinal(Math.max(1, e.rank))} in ${RANK_KINDS[kind].label.toLowerCase()}`}</span>
      </span>
      <span className="text-xl font-bold" style={{ color: RANK_KINDS[kind].color }}>{e.line}</span>
      <span className="text-[13px] leading-snug" style={{ color: 'var(--text)' }}>{e.why ?? e.sub}</span>
    </Link>
  );
}

function Row({ kind, e }: { kind: RankKind; e: RankEntry }) {
  return (
    <Link href={e.href} className="flex min-h-[76px] items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors hover:bg-[var(--bg-hover)]"
      style={{ background: 'var(--bg-card)', borderColor: 'var(--border-soft)' }}>
      <RankRing src={e.photo} name={e.name} team={e.team} size={56} ranks={ringRanks(kind, e)} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-bold" style={{ color: 'var(--text-bright)' }}>
          {e.name} <span className="text-[12px] font-medium" style={{ color: 'var(--text-muted)' }}>{e.team} · {e.pos}{e.l5 ? ` · ${e.l5}` : ''}</span>
        </span>
        <span className="text-[14px] font-semibold" style={{ color: RANK_KINDS[kind].color }}>{e.line}</span>
        {e.why
          ? <span className="text-[12.5px] leading-snug" style={{ color: 'var(--text)' }}>{e.why}</span>
          : <span className="truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>{e.sub}</span>}
      </span>
    </Link>
  );
}

// Only places with a badge (top 100) are listed; `pool` = everyone ranked.
export function RankingBoard({ kind, entries, pool }: { kind: RankKind; entries: RankEntry[]; pool?: number }) {
  const [leader, ...rest] = entries.slice(0, BADGE_MAX);
  if (!leader) return null;
  const shown = rest.slice(0, SHOWN - 1);
  const hidden = rest.slice(SHOWN - 1);
  return (
    <div className="flex flex-col gap-2">
      <Leader kind={kind} e={leader} pool={pool} />
      {shown.map(e => <Row key={e.playerId} kind={kind} e={e} />)}
      {hidden.length > 0 && (
        <details className="group">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-center rounded-xl border text-[13px] font-bold [&::-webkit-details-marker]:hidden"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border)', color: 'var(--text-bright)' }}>
            <span className="group-open:hidden">{moreLabel(hidden)}</span>
            <span className="hidden group-open:inline">Show fewer</span>
          </summary>
          <div className="mt-2 flex flex-col gap-2">
            {hidden.map(e => <Row key={e.playerId} kind={kind} e={e} />)}
          </div>
        </details>
      )}
    </div>
  );
}

// Attack · Defense · Goalies: each its own page, so each can rank in search.
export function RankingTabs({ active }: { active: RankKind }) {
  return (
    <nav aria-label="Rankings" className="grid grid-cols-3 gap-2">
      {(Object.keys(RANK_KINDS) as RankKind[]).map(k => {
        const on = k === active;
        const c = RANK_KINDS[k].color;
        return (
          <Link key={k} href={RANK_KINDS[k].href} aria-current={on ? 'page' : undefined}
            className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border text-[14px] font-bold"
            style={on ? { borderColor: c, background: `${c}1f`, color: 'var(--text-bright)' } : { borderColor: 'var(--border)', background: 'var(--bg-card)', color: 'var(--text)' }}>
            <RankIcon kind={k} size={18} color={on ? c : 'currentColor'} />
            {RANK_KINDS[k].label}
          </Link>
        );
      })}
    </nav>
  );
}

// "How to read the ring": the tiers and the two-ring case, once per page.
// `photo`: the leader's, so the examples look like the rows above.
export function BadgeLegend({ kind, photo }: { kind: RankKind; photo?: string | null }) {
  const two = kind === 'defense' ? { attack: 12, defense: 3 } : kind === 'attack' ? { attack: 3, defense: 12 } : null;
  const items = [
    { key: 'top', ranks: { [kind]: 3 }, text: 'Top 3' },
    { key: 'full', ranks: { [kind]: 8 }, text: 'Top 10' },
    { key: 'quiet', ranks: { [kind]: 42 }, text: '11–100' },
    two ? { key: 'two', ranks: two, text: 'Two rankings' } : { key: 'none', ranks: { [kind]: 140 }, text: 'Below 100' },
  ];
  return (
    <div className="flex flex-col gap-3 rounded-2xl border px-4 py-4" style={{ borderColor: 'var(--border-soft)' }}>
      <span className="text-[11px] font-bold tracking-[1.4px]" style={{ color: 'var(--text-muted)' }}>HOW TO READ THE RING</span>
      <div className="grid grid-cols-4 gap-2 text-center">
        {items.map(t => (
          <span key={t.key} className="flex flex-col items-center gap-2">
            <RankRing src={photo} name="" size={52} ranks={t.ranks} bg="var(--bg)" />
            <span className="text-[12px]" style={{ color: 'var(--text)' }}>{t.text}</span>
          </span>
        ))}
      </div>
      <p className="text-[13px] leading-snug" style={{ color: 'var(--text)' }}>
        The ring&apos;s colour is the ranking: orange attack, blue defense, purple goalies. The number is the player&apos;s place. In two rankings, two rings: attack outside. All three rank the last five games.
      </p>
    </div>
  );
}
