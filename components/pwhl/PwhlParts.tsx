import { img } from '@/lib/img';
import { Flag } from '@/components/nation/Flag';
import { flagCode, teamLogo, type FormRow, type StandingRow, type Upcoming } from '@/lib/pwhl';

// Shared pieces of the PWHL pilot pages (/pwhl in English, /cesky-v-pwhl in
// Czech): a form list, standings and upcoming games. Photos and logos come
// from the league's own assets (as NHL headshots come from NHL.com).

const MONO = { fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' } as const;
const CARD = { background: 'var(--bg-card)', borderColor: 'var(--border-soft)' } as const;

export type FormLabels = {
  // The user's own wording: "4+2 in 5 games", "10.2 minutes for a point".
  games: (r: FormRow) => string; minutes: (r: FormRow) => string | null;
  // The ranking table: column heads, then the bare numbers under them.
  head: { player: string; games: string; minutes: string };
  short: (gp: number) => string; // "4 games", shown when fewer than five
  num: (n: number) => string;    // 10.2 / 10,2
  pos: (isD: boolean) => string; empty: string;
};

// A team's logo on a light tile: the league is new, its logos are part of
// what people come to see, and several are dark on our background.
export function Logo({ teamId, size = 16 }: { teamId: string; size?: number }) {
  const src = teamLogo(teamId);
  if (!src) return null;
  const pad = Math.round(size * 0.12);
  return (
    <span className="inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size, padding: pad, borderRadius: Math.round(size * 0.22), background: '#F2EFE9' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={img(src, size * 2)} alt="" width={size - 2 * pad} height={size - 2 * pad} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
    </span>
  );
}

function Photo({ src, name, size }: { src: string | null; name: string; size: number }) {
  return (
    <span className="inline-flex shrink-0 overflow-hidden rounded-full" style={{ width: size, height: size, background: 'var(--bg-hover)' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={img(src, size * 2)} alt={name} width={size} height={size} className="h-full w-full object-cover object-top" />}
    </span>
  );
}

const flagOf = (r: FormRow, on: boolean) => on && flagCode(r.country)
  ? <span title={r.country} className="ml-1.5 inline-flex align-[-1px]"><Flag code={flagCode(r.country)!} width={16} /></span> : null;

// Number one gets the stage: big photo, the team, and the two plain lines.
function Leader({ r, team, l, flags }: { r: FormRow; team: string; l: FormLabels; flags: boolean }) {
  const minutes = l.minutes(r);
  return (
    <div className="flex flex-col gap-4 rounded-2xl border p-4" style={{ ...CARD, borderColor: 'var(--heat)' }}>
      <div className="flex items-center gap-4">
        <span className="text-6xl font-bold leading-none" style={{ ...MONO, color: 'var(--heat)' }}>1</span>
        <Photo src={r.photo} name={r.name} size={84} />
        <span className="flex min-w-0 flex-col gap-1.5">
          <b className="text-xl leading-tight" style={{ color: 'var(--text-bright)' }}>{r.name}{flagOf(r, flags)}</b>
          <span className="flex items-center gap-2 text-sm">
            <Logo teamId={r.teamId} size={28} />
            <b className="leading-tight" style={{ color: 'var(--text-bright)' }}>{team}</b>
          </span>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{l.pos(r.isD)}</span>
        </span>
      </div>
      <div className="flex flex-col gap-0.5 border-t pt-3 text-lg font-semibold" style={{ borderColor: 'var(--border-soft)' }}>
        <span style={{ color: 'var(--text-bright)' }}>{l.games(r)}</span>
        {minutes && <span style={{ color: 'var(--heat)' }}>{minutes}</span>}
      </div>
    </div>
  );
}

// Ranks 2+: a real table. Rank | who she is | her numbers, each in its own
// column, the column heads say what the numbers are.
const COLS = { gridTemplateColumns: '24px minmax(0,1fr) 50px 56px' } as const;

export function FormList({ rows, teams, l, flags = true }: { rows: FormRow[]; teams: Map<string, string>; l: FormLabels; flags?: boolean }) {
  if (!rows.length) return <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{l.empty}</p>;
  const [first, ...rest] = rows;
  return (
    <div className="flex flex-col gap-5">
      <Leader r={first} team={teams.get(first.team) ?? first.team} l={l} flags={flags} />
      {rest.length > 0 && (
        <div>
          <div className="grid items-end gap-2 pb-2 text-[10px] font-bold uppercase leading-tight" style={{ ...COLS, ...MONO, color: 'var(--text-muted)', letterSpacing: 0.8 }}>
            <span>#</span><span>{l.head.player}</span><span className="text-right">{l.head.games}</span><span className="text-right">{l.head.minutes}</span>
          </div>
          <ol>
            {rest.map((r, k) => (
              <li key={r.id} className="grid items-center gap-2 border-t py-3" style={{ ...COLS, borderColor: 'var(--border-soft)' }}>
                <span className="text-2xl font-bold" style={{ ...MONO, color: k < 2 ? 'var(--heat)' : 'var(--text-bright)' }}>{k + 2}</span>
                <span className="flex min-w-0 items-center gap-2.5">
                  <Photo src={r.photo} name={r.name} size={36} />
                  <span className="flex min-w-0 flex-col gap-1">
                    <b className="text-[15px] leading-tight" style={{ color: 'var(--text-bright)' }}>{r.name}{flagOf(r, flags)}</b>
                    <span className="flex min-w-0 items-center gap-1.5 text-xs">
                      <Logo teamId={r.teamId} size={20} />
                      <span className="min-w-0 leading-tight" style={{ color: 'var(--text)' }}>{teams.get(r.team) ?? r.team}</span>
                    </span>
                  </span>
                </span>
                <span className="flex flex-col items-end">
                  <b className="text-lg leading-none" style={{ ...MONO, color: 'var(--text-bright)' }}>{r.g}+{r.a}</b>
                  {r.gp < 5 && <span className="mt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>{l.short(r.gp)}</span>}
                </span>
                <b className="text-right text-lg leading-none" style={{ ...MONO, color: 'var(--heat)' }}>{r.minPerPoint != null ? l.num(r.minPerPoint) : '–'}</b>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export function Standings({ rows, l }: { rows: StandingRow[]; l: { gp: string; wl: string; pts: string } }) {
  const conferences = [...new Set(rows.map(r => r.conference))];
  const grid = { gridTemplateColumns: '16px minmax(0,1fr) 26px 40px 30px' } as const; // GP, W-L, points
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
              <b className="flex min-w-0 items-center gap-2" style={{ color: 'var(--text-bright)' }}><Logo teamId={r.teamId} size={32} /><span className="truncate">{r.name}</span></b>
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
        <Logo teamId={g.awayId} size={30} />{g.awayName}
        <span style={{ color: 'var(--text-muted)' }}>@</span>
        <Logo teamId={g.homeId} size={30} />{g.homeName}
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
