import Link from 'next/link';
import { Headshot, TeamChip } from '@/components/ds';
import { MILESTONE, paceAnswer, trendLine, type PaceRow, type PaceView } from '@/lib/points-pace';
import { mugshot } from '@/lib/scorers-data';
import { slugify } from '@/lib/urls';
import { posLabel } from '@/lib/player-row';

// /points-pace per the prototype approved 2026-12-22: the answer first, then
// one row per player with his season pace and, under it, his last five games'
// pace against the 100-point line.

const MONO = { fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' } as const;
const CARD = { background: 'var(--bg-card)', borderColor: 'var(--border-soft)' } as const;
const SEASON = '#ff5a24', FORM = '#3d8bff';
const href = (r: PaceRow) => `/players/${r.id}/${slugify(r.name)}`;

export const PACE_FAQ = [
  { q: 'How is a points pace worked out?', a: 'His points so far, plus his points per game times the games his team has left. A player who missed time is not credited with games he can no longer play. Players with fewer than 10 games are left out: their pace swings too much.' },
  { q: 'Why show the last five games too?', a: 'A season pace says where he would finish if nothing changed. The last five games say whether it is changing: the blue bar is where he finishes if he keeps scoring at his rate of the last five games he played.' },
  { q: 'How often is this updated?', a: 'After every game night: season totals come from NHL.com, the last five games from our own game logs.' },
];

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  return <span className="block h-2 rounded-r" style={{ width: `${Math.max(2, Math.min(100, (value / max) * 100))}%`, background: color }} />;
}

function Row({ r, i, max, date }: { r: PaceRow; i: number; max: number; date: string }) {
  const line = (MILESTONE / max) * 100;
  return (
    <Link href={href(r)} className="flex flex-col gap-2 border-b px-3 py-3 transition-colors last:border-b-0 hover:bg-[var(--bg-hover)]" style={{ borderColor: 'var(--border-soft)' }}>
      <span className="flex items-center gap-3">
        <span className="w-5 shrink-0 text-xs font-bold" style={{ ...MONO, color: 'var(--text-muted)' }}>{i + 1}</span>
        <span className="relative shrink-0">
          <Headshot src={mugshot(r.id, r.team, date)} name={r.name} team={r.team} size={44} />
          <span className="absolute -bottom-1 -right-1"><TeamChip abbrev={r.team} size={18} /></span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-bold" style={{ color: 'var(--text-bright)' }}>{r.name}</span>
          <span className="truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>{r.team} · {posLabel(r.pos)} · {r.points} pts in {r.gp} games</span>
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <span className="text-[22px] font-black leading-none tabular-nums" style={{ color: r.seasonPace >= MILESTONE ? SEASON : 'var(--text-bright)' }}>{r.seasonPace}</span>
          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>point pace</span>
        </span>
      </span>
      <span className="relative ml-8 flex flex-col gap-1">
        <span aria-hidden className="absolute -bottom-1 -top-1 border-l-2 border-dashed" style={{ left: `${line}%`, borderColor: 'var(--text-muted)' }} />
        <Bar value={r.seasonPace} max={max} color={SEASON} />
        {r.formPace != null && <Bar value={r.formPace} max={max} color={FORM} />}
      </span>
      <span className="ml-8 text-[12.5px] leading-snug" style={{ color: 'var(--text)' }}>{trendLine(r)}</span>
    </Link>
  );
}

export function PaceBody({ v, day, date }: { v: PaceView; day: string; date: string }) {
  const max = Math.max(MILESTONE * 1.2, ...v.rows.map(r => Math.max(r.seasonPace, r.formPace ?? 0)));
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5 pb-20 lg:pb-0">
      <header>
        <p className="text-[11px] font-bold" style={{ ...MONO, color: 'var(--heat)', letterSpacing: 1.4 }}>NHL POINTS PACE · {day.toUpperCase()}</p>
        <h1 className="mt-1 text-[32px] font-black leading-[1.05] tracking-tight" style={{ color: 'var(--text-bright)' }}>Who&apos;s on pace for 100 points?</h1>
        <p className="mt-2 text-[15px] leading-snug" style={{ color: 'var(--text)' }}>{paceAnswer(v)}</p>
      </header>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]" style={{ color: 'var(--text-muted)' }}>
        <span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded-r" style={{ background: SEASON }} />Season pace</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded-r" style={{ background: FORM }} />Pace of his last 5 games</span>
        <span className="flex items-center gap-1.5"><span className="h-3 border-l-2 border-dashed" style={{ borderColor: 'var(--text-muted)' }} />100 points</span>
      </p>
      {v.rows.length === 0 ? (
        <p className="rounded-2xl border p-4 text-[14px]" style={CARD}>Not enough games yet this season.</p>
      ) : (
        <section className="overflow-hidden rounded-2xl border" style={CARD} aria-label="Points pace">
          {v.rows.map((r, i) => <Row key={r.id} r={r} i={i} max={max} date={date} />)}
        </section>
      )}
      <section className="flex flex-col gap-2">
        {PACE_FAQ.map(f => (
          <details key={f.q} className="rounded-2xl border px-4 py-3" style={CARD}>
            <summary className="cursor-pointer text-[14px] font-bold" style={{ color: 'var(--text-bright)' }}>{f.q}</summary>
            <p className="mt-2 text-[13.5px] leading-relaxed" style={{ color: 'var(--text)' }}>{f.a}</p>
          </details>
        ))}
      </section>
      <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
        Also: <Link href="/hot" className="font-bold" style={{ color: 'var(--heat)' }}>who&apos;s hottest right now</Link> · <Link href="/goal-scorers" className="font-bold" style={{ color: 'var(--heat)' }}>who scores tonight</Link>
      </p>
    </div>
  );
}
