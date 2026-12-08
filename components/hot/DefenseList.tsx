'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Headshot } from '@/components/ds/Headshot';
import { relText, type DefenseRow } from '@/lib/defense';

const MONO = { fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' } as const;
const FILTERS = [{ key: 'all', label: 'All skaters' }, { key: 'D', label: 'Defensemen' }, { key: 'F', label: 'Forwards' }] as const;
type Filter = typeof FILTERS[number]['key'];
const POS: Record<string, string> = { C: 'C', L: 'LW', R: 'RW', D: 'D' };
const tone = (rel: number) => (Math.abs(rel) < 0.005 ? 'var(--text-muted)' : rel < 0 ? 'var(--rise)' : 'var(--cold)');

// Bar centred on his team without him: right of the line = fewer shots
// against (good), left = more. ±50 % fills a side.
function Bar({ rel }: { rel: number }) {
  const w = (Math.min(Math.abs(rel), 0.5) / 0.5) * 50;
  return (
    <span className="relative block h-1.5 w-full max-w-[260px] rounded-full lg:max-w-[520px]" style={{ background: 'var(--border)' }}>
      <span className="absolute inset-y-0 rounded-full" style={{ left: rel <= 0 ? '50%' : `${50 - w}%`, width: `${w}%`, background: tone(rel) }} />
      <span aria-hidden className="absolute -top-1 h-3.5 w-px" style={{ left: '50%', background: 'var(--text-muted)' }} />
    </span>
  );
}

function Row({ r, rank }: { r: DefenseRow; rank: number }) {
  const now = relText(r.rel);
  const season = r.seasonRel == null ? null : relText(r.seasonRel);
  return (
    <Link href={r.href} className="flex min-h-[64px] items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors hover:bg-[var(--bg-hover)] lg:px-4"
      style={{ background: 'var(--bg-card)', borderColor: 'var(--border-soft)' }}>
      <span className="w-6 shrink-0 text-right text-sm font-bold tabular-nums" style={{ ...MONO, color: 'var(--text-muted)' }}>{rank}</span>
      <Headshot src={`https://assets.nhle.com/mugs/nhl/latest/${r.playerId}.png`} name={r.name} team={r.team} size={34} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-[14px] font-bold" style={{ color: 'var(--text-bright)' }}>
          {r.name} <span className="text-[12px] font-normal" style={{ color: 'var(--text-muted)' }}>{r.team} · {POS[r.pos] ?? r.pos}</span>
        </span>
        <Bar rel={r.rel} />
        <span className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {Math.round(r.toiPerGame)} min a game at 5-on-5{season ? ` · season: ${season.word === 'same' ? 'same as team' : `${season.pct}% ${season.word}`}` : ''}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
        <span className="text-xl font-extrabold tabular-nums" style={{ color: tone(r.rel) }}>{now.word === 'same' ? '±0%' : `${now.pct}%`}</span>
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{now.word === 'same' ? 'same as team' : `${now.word} shots against`}</span>
      </span>
    </Link>
  );
}

export function DefenseList({ rows }: { rows: DefenseRow[] }) {
  const [f, setF] = useState<Filter>('all');
  const shown = rows.filter(r => f === 'all' || (f === 'D' ? r.pos === 'D' : r.pos !== 'D'));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Position">
        {FILTERS.map(x => (
          <button key={x.key} type="button" onClick={() => setF(x.key)} aria-pressed={f === x.key}
            className="min-h-[40px] rounded-full border px-3.5 text-[13px] font-semibold"
            style={f === x.key ? { background: 'var(--bg-hover)', borderColor: 'var(--border)', color: 'var(--text-bright)' } : { borderColor: 'var(--border-soft)', color: 'var(--text)' }}>
            {x.label}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        {shown.slice(0, 100).map((r, i) => <Row key={r.playerId} r={r} rank={i + 1} />)}
      </div>
    </div>
  );
}
