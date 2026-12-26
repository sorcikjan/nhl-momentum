import type { FormRow, StandingRow, Upcoming } from '@/lib/pwhl';

// Shared pieces of the PWHL pilot pages (/pwhl in English, /cesky-v-pwhl in
// Czech): a form list, standings and upcoming games. No team logos (we have
// none licensed): team names in text.

const MONO = { fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' } as const;
const CARD = { background: 'var(--bg-card)', borderColor: 'var(--border-soft)' } as const;

export type FormLabels = {
  locale: string; gamesShort: string; minPerPoint: string; vsLeague: (x: string) => string;
  pos: (isD: boolean) => string; empty: string;
};

const dec = (n: number, locale: string) => n.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Points in each of the last five games as small bars, a zero as a stub.
function Bars({ series }: { series: number[] }) {
  const max = Math.max(1, ...series);
  return (
    <span className="flex h-[22px] items-end gap-[2px]" aria-hidden>
      {series.map((v, i) => (
        <i key={i} className="block w-[6px] rounded-sm" style={{ height: 4 + 18 * v / max, background: v ? 'var(--heat)' : 'var(--border-soft)' }} />
      ))}
    </span>
  );
}

export function FormList({ rows, teams, leagueMpp, l }: { rows: FormRow[]; teams: Map<string, string>; leagueMpp: number | null; l: FormLabels }) {
  if (!rows.length) return <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{l.empty}</p>;
  return (
    <ol className="rounded-xl border px-3" style={CARD}>
      {rows.map((r, i) => {
        const factor = r.minPerPoint && leagueMpp ? leagueMpp / r.minPerPoint : null;
        return (
          <li key={r.id} className="grid items-center gap-1.5 border-t py-2.5 first:border-t-0"
            style={{ gridTemplateColumns: '16px minmax(0,1fr) 38px 40px 56px', borderColor: 'var(--border-soft)' }}>
            <span className="text-xs" style={{ ...MONO, color: 'var(--text-muted)' }}>{i + 1}</span>
            <span className="min-w-0">
              <b className="block truncate text-sm" style={{ color: 'var(--text-bright)' }}>{r.name}</b>
              <span className="block truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>{teams.get(r.team) ?? r.team} · {l.pos(r.isD)}</span>
            </span>
            <span>
              <b className="block text-sm" style={{ color: 'var(--text-bright)' }}>{r.g}+{r.a}</b>
              <span className="block text-[11px]" style={{ color: 'var(--text-muted)' }}>{r.gp} {l.gamesShort}</span>
            </span>
            <Bars series={r.series} />
            <span className="text-right">
              <b className="block text-sm" style={{ ...MONO, color: 'var(--text-bright)' }}>{r.minPerPoint ? dec(r.minPerPoint, l.locale) : '–'}</b>
              <span className="block text-[11px]" style={{ color: 'var(--text-muted)' }}>{l.minPerPoint}</span>
              {factor && <span className="block text-[10px]" style={{ color: factor >= 1 ? 'var(--heat)' : 'var(--text-muted)' }}>{l.vsLeague(dec(factor, l.locale))}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function Standings({ rows, l }: { rows: StandingRow[]; l: { team: string; gp: string; wl: string; pts: string } }) {
  const conferences = [...new Set(rows.map(r => r.conference))];
  const grid = { gridTemplateColumns: '18px minmax(0,1fr) 28px 44px 32px' } as const;
  return (
    <div className="flex flex-col gap-4">
      {conferences.map(c => (
        <div key={c} className="rounded-xl border px-3 pb-1" style={CARD}>
          <div className="grid gap-2 py-2 text-[11px] font-bold" style={{ ...grid, ...MONO, color: 'var(--text-muted)', letterSpacing: 1 }}>
            <span /><span>{c.toUpperCase()}</span><span>{l.gp}</span><span>{l.wl}</span><span className="text-right">{l.pts}</span>
          </div>
          {rows.filter(r => r.conference === c).map((r, i) => (
            <div key={r.team} className="grid gap-2 border-t py-2 text-sm" style={{ ...grid, borderColor: 'var(--border-soft)', color: 'var(--text)' }}>
              <span style={{ color: 'var(--text-muted)' }}>{i + 1}</span>
              <b className="truncate" style={{ color: 'var(--text-bright)' }}>{r.name}</b>
              <span>{r.gp}</span><span>{r.w}-{r.l}</span>
              <b className="text-right" style={{ color: 'var(--text-bright)' }}>{r.pts}</b>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function UpcomingCard({ g, when, derby }: { g: Upcoming; when: string; derby?: string }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border px-4 py-3.5"
      style={{ ...CARD, borderColor: g.derby ? 'var(--heat)' : CARD.borderColor }}>
      <span className="text-[10px] font-bold" style={{ ...MONO, color: g.derby ? 'var(--heat)' : 'var(--text-muted)', letterSpacing: 1.1 }}>
        {g.derby && derby ? `${derby} · ` : ''}{when}
      </span>
      <span className="text-sm font-bold" style={{ color: 'var(--text-bright)' }}>{g.awayName} @ {g.homeName}</span>
      <span className="text-xs" style={{ color: 'var(--text)' }}>
        {g.awayPlayers.length > 0 && <>{g.away}: <b style={{ color: 'var(--text-bright)' }}>{g.awayPlayers.join(', ')}</b></>}
        {g.awayPlayers.length > 0 && g.homePlayers.length > 0 && ' · '}
        {g.homePlayers.length > 0 && <>{g.home}: <b style={{ color: 'var(--text-bright)' }}>{g.homePlayers.join(', ')}</b></>}
      </span>
    </div>
  );
}

export function Tile({ big, small }: { big: string; small: string }) {
  return (
    <div className="rounded-xl border p-3" style={CARD}>
      <b className="block text-2xl" style={{ color: 'var(--text-bright)' }}>{big}</b>
      <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>{small}</span>
    </div>
  );
}

export const Note = ({ children }: { children: React.ReactNode }) =>
  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>{children}</p>;
