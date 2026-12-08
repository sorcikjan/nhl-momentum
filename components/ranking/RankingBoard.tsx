import Link from 'next/link';
import { Headshot } from '@/components/ds';
import { BADGE_MAX, RANK_KINDS, ordinal, type RankEntry, type RankKind } from '@/lib/ranking-board';
import { RankBadge, RankIcon } from './RankBadge';

// One ranking (attack, defense or goalies), prototype 2026-12-08: the leader
// big, then one row per player — badge with his place, photo, one sentence
// and his season. Ten shown, the rest behind "Show more".
const SHOWN = 10;

function Leader({ kind, e, pool }: { kind: RankKind; e: RankEntry; pool?: number }) {
  const c = RANK_KINDS[kind].color;
  return (
    <Link href={e.href} className="flex flex-col items-center gap-3 rounded-2xl border px-4 pb-5 pt-6 text-center transition-colors hover:bg-[var(--bg-hover)]"
      style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}>
      <span className="relative" style={{ width: 150, height: 132 }}>
        <span className="absolute left-0 top-0"><Headshot src={e.photo} name={e.name} team={e.team} size={132} /></span>
        <span className="absolute right-0" style={{ bottom: -6 }}><RankBadge kind={kind} rank={1} size={64} /></span>
        <span className="absolute flex items-center justify-center rounded-full" style={{ right: -6, bottom: 36, width: 30, height: 30, background: c, border: '3px solid var(--bg-card)' }}>
          <RankIcon kind={kind} size={15} color="#0a0b0f" stroke={2.4} />
        </span>
      </span>
      <span className="flex flex-col gap-1">
        <span className="text-[22px] font-extrabold tracking-tight" style={{ color: 'var(--text-bright)' }}>{e.name}</span>
        <span className="text-[13px]" style={{ color: 'var(--text-muted)' }}>{e.team} · {e.pos} · {pool ? `1st of ${pool}` : `1st in ${RANK_KINDS[kind].label.toLowerCase()}`}</span>
      </span>
      <span className="text-xl font-bold" style={{ color: c }}>{e.line}</span>
      <span className="text-[13px] leading-snug" style={{ color: 'var(--text)' }}>{e.sub}</span>
    </Link>
  );
}

function Row({ kind, e }: { kind: RankKind; e: RankEntry }) {
  return (
    <Link href={e.href} className="flex min-h-[76px] items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors hover:bg-[var(--bg-hover)]"
      style={{ background: 'var(--bg-card)', borderColor: 'var(--border-soft)' }}>
      <RankBadge kind={kind} rank={e.rank} />
      <Headshot src={e.photo} name={e.name} team={e.team} size={52} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-bold" style={{ color: 'var(--text-bright)' }}>
          {e.name} <span className="text-[12px] font-medium" style={{ color: 'var(--text-muted)' }}>{e.team} · {e.pos}</span>
        </span>
        <span className="text-[14px] font-semibold" style={{ color: RANK_KINDS[kind].color }}>{e.line}</span>
        <span className="truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>{e.sub}</span>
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
            <span className="group-open:hidden">Show {ordinal(SHOWN + 1)}–{ordinal(SHOWN + hidden.length)}</span>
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

// "How to read the badge": the three tiers, once per page.
export function BadgeLegend({ kind }: { kind: RankKind }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border px-4 py-4" style={{ borderColor: 'var(--border-soft)' }}>
      <span className="text-[11px] font-bold tracking-[1.4px]" style={{ color: 'var(--text-muted)' }}>HOW TO READ THE BADGE</span>
      <div className="grid grid-cols-3 gap-2.5 text-center">
        {[{ rank: 3, text: 'Top 10' }, { rank: 42, text: '11–100' }, { rank: 140, text: 'Below 100' }].map(t => (
          <span key={t.rank} className="flex flex-col items-center gap-1.5">
            <RankBadge kind={kind} rank={t.rank} />
            <span className="text-[12px]" style={{ color: 'var(--text)' }}>{t.text}</span>
          </span>
        ))}
      </div>
      <p className="text-[13px] leading-snug" style={{ color: 'var(--text)' }}>
        The number is the player&apos;s place. Flame = attack, shield = defense, mask = goalies. All three rank the last five games.
      </p>
    </div>
  );
}
