import { img } from '@/lib/img';
import { teamLogo, type FormRow, type StandingRow, type Upcoming } from '@/lib/pwhl';

// Shared pieces of the PWHL pilot pages (/pwhl in English, /cesky-v-pwhl in
// Czech): a form list, standings and upcoming games. Photos and logos come
// from the league's own assets (as NHL headshots come from NHL.com).

const MONO = { fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' } as const;
const CARD = { background: 'var(--bg-card)', borderColor: 'var(--border-soft)' } as const;

export type FormLabels = {
  // "4+2 v 5 zápasech", "23,2 minuty na bod": plain words, no table headers.
  games: (r: FormRow) => string; minutes: (r: FormRow) => string | null;
  pos: (isD: boolean) => string; empty: string;
};

// A team's logo, 50×50 from the league's assets.
export function Logo({ teamId, size = 16 }: { teamId: string; size?: number }) {
  const src = teamLogo(teamId);
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={img(src, size)} alt="" width={size} height={size} className="shrink-0" style={{ width: size, height: size, objectFit: 'contain' }} loading="lazy" />;
}

function Photo({ src, name }: { src: string | null; name: string }) {
  return (
    <span className="inline-flex h-11 w-11 shrink-0 overflow-hidden rounded-full" style={{ background: 'var(--bg-hover)' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={img(src, 44)} alt={name} width={44} height={44} className="h-full w-full object-cover object-top" loading="lazy" />}
    </span>
  );
}

export function FormList({ rows, teams, l }: { rows: FormRow[]; teams: Map<string, string>; l: FormLabels }) {
  if (!rows.length) return <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{l.empty}</p>;
  return (
    <ol className="rounded-xl border px-3" style={CARD}>
      {rows.map((r, i) => {
        const minutes = l.minutes(r);
        return (
          <li key={r.id} className="flex items-center gap-3 border-t py-3 first:border-t-0" style={{ borderColor: 'var(--border-soft)' }}>
            <span className="w-8 shrink-0 text-center text-2xl font-bold" style={{ ...MONO, color: i < 3 ? 'var(--heat)' : 'var(--text-bright)' }}>{i + 1}</span>
            <Photo src={r.photo} name={r.name} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <b className="truncate text-[15px]" style={{ color: 'var(--text-bright)' }}>{r.name}</b>
              <span className="text-sm" style={{ color: 'var(--text-bright)' }}>
                {l.games(r)}{minutes && <span style={{ color: 'var(--heat)' }}> · {minutes}</span>}
              </span>
              <span className="flex min-w-0 items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <Logo teamId={r.teamId} size={14} /><span className="truncate">{teams.get(r.team) ?? r.team} · {l.pos(r.isD)}</span>
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function Standings({ rows, l }: { rows: StandingRow[]; l: { gp: string; wl: string; pts: string } }) {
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
            <div key={r.team} className="grid items-center gap-2 border-t py-2 text-sm" style={{ ...grid, borderColor: 'var(--border-soft)', color: 'var(--text)' }}>
              <span style={{ color: 'var(--text-muted)' }}>{i + 1}</span>
              <b className="flex min-w-0 items-center gap-2" style={{ color: 'var(--text-bright)' }}><Logo teamId={r.teamId} size={18} /><span className="truncate">{r.name}</span></b>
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
      <span className="flex flex-wrap items-center gap-1.5 text-sm font-bold" style={{ color: 'var(--text-bright)' }}>
        <Logo teamId={g.awayId} size={20} />{g.awayName}
        <span style={{ color: 'var(--text-muted)' }}>@</span>
        <Logo teamId={g.homeId} size={20} />{g.homeName}
      </span>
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
