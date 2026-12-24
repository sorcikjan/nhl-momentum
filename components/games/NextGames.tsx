import Link from 'next/link';
import type { NextGame } from '@/lib/game-timeline';
import { gameUrl } from '@/lib/urls';
import { teamColor } from '@/lib/team-colors';

// Each team's next game after this one, linked to its preview and pick.
export default function NextGames({ teams }: { teams: { abbrev: string; next: NextGame | null }[] }) {
  const rows = teams.filter(t => t.next);
  if (!rows.length) return null;
  return (
    <div className="grid grid-cols-2 gap-2">
      {rows.map(({ abbrev, next }) => {
        const n = next!;
        const homeGame = n.home === abbrev;
        const opp = homeGame ? n.away : n.home;
        const day = new Date(`${n.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
        return (
          <Link key={abbrev} href={gameUrl(n.id, n.away, n.home, n.date)} className="min-w-0 rounded-xl border p-3 text-[13px] hover:opacity-85"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border)', color: 'var(--text)' }}>
            <b className="block truncate" style={{ color: 'var(--text-bright)' }}>{teamColor(abbrev).name}</b>
            <span className="block truncate">{homeGame ? 'vs' : 'at'} {teamColor(opp).name}</span>
            <span className="block truncate" style={{ color: 'var(--text-muted)' }}>{day}</span>
            <span className="mt-1 block text-xs font-bold" style={{ color: 'var(--heat)' }}>Preview &amp; pick →</span>
          </Link>
        );
      })}
    </div>
  );
}
