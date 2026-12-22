'use client';
// Heat board with a position and team filter (competitor analysis 2026-12-22:
// fans want "who's hot among defensemen" or "on my team" without scanning 50
// rows). Filters the top 50 already on the page; places stay league places.
import { useMemo, useState } from 'react';
import { RankingBoard } from './RankingBoard';
import { isDefense, type RankEntry } from '@/lib/ranking-board';

type Pos = 'all' | 'F' | 'D';
const POS: { key: Pos; label: string }[] = [
  { key: 'all', label: 'All skaters' }, { key: 'F', label: 'Forwards' }, { key: 'D', label: 'Defensemen' },
];

export function HeatBoardFilter({ entries }: { entries: RankEntry[] }) {
  const [pos, setPos] = useState<Pos>('all');
  const [team, setTeam] = useState('');
  const teams = useMemo(() => [...new Set(entries.map(e => e.team).filter(Boolean))].sort(), [entries]);
  const shown = entries.filter(e => (pos === 'all' || (pos === 'D') === isDefense(e)) && (!team || e.team === team));
  const chip = (on: boolean) => on
    ? { background: 'var(--text-bright)', color: 'var(--bg)', borderColor: 'var(--text-bright)' }
    : { background: 'var(--bg-card)', color: 'var(--text)', borderColor: 'var(--border)' };
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Filter the ranking" className="flex flex-wrap items-center gap-2">
        {POS.map(p => (
          <button key={p.key} type="button" aria-pressed={pos === p.key} onClick={() => setPos(p.key)}
            className="min-h-[40px] rounded-full border px-4 text-[13px] font-bold" style={chip(pos === p.key)}>
            {p.label}
          </button>
        ))}
        <label className="sr-only" htmlFor="heat-team">Team</label>
        <select id="heat-team" value={team} onChange={e => setTeam(e.target.value)}
          className="min-h-[40px] rounded-full border px-3 text-[13px] font-bold" style={chip(team !== '')}>
          <option value="">All teams</option>
          {teams.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      {shown.length > 0
        ? <RankingBoard kind="attack" entries={shown} />
        : (
          <p className="rounded-xl border p-5 text-sm" style={{ background: 'var(--bg-card)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
            No {team || ''} {pos === 'D' ? 'defensemen' : pos === 'F' ? 'forwards' : 'skaters'} in the top 50 right now.
          </p>
        )}
    </div>
  );
}
