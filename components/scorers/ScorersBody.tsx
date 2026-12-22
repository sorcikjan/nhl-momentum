import Link from 'next/link';
import { Headshot, TeamChip } from '@/components/ds';
import type { ScorerGame, ScorerPick, ScorersView } from '@/lib/scorers';
import type { RecordSummary } from '@/lib/scorers-record';
import { mugshot } from '@/lib/scorers-data';
import { slugify } from '@/lib/urls';

// /goal-scorers per the approved prototype v4 (22 Dec 2026): the answer first
// (three names with one reason each), the record in one line, then the likeliest
// scorer in every game with four more behind a tap. Method and accuracy folded.

const MONO = { fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' } as const;
const CARD = { background: 'var(--bg-card)', borderColor: 'var(--border-soft)' } as const;
const pct = (p: number) => `${Math.round(p * 100)}%`;
const href = (p: ScorerPick) => `/players/${p.id}/${slugify(p.name)}`;
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).replace(':00', '');
const lastName = (n: string) => n.split(' ').slice(1).join(' ') || n;

export function scorersFaq(r: RecordSummary) {
  const cal = r.calibration.map(c => `when we give players ${c.said}, they score about ${c.happened}% of the time`).join('; ');
  return [
    {
      q: 'How accurate are these chances?',
      a: `Since ${r.sinceLabel}, the ten likeliest scorers each night scored ${r.topTenPct}% of the time; the average player on these pages scores in ${r.basePct}% of his games.${cal ? ` ${cal[0].toUpperCase()}${cal.slice(1)}.` : ''} ${r.live ? `Graded every night on ${r.playerGames.toLocaleString('en-US')} player games.` : `Tested on ${r.playerGames.toLocaleString('en-US')} player games with only what was known before each game; the nightly record takes over after two weeks.`}`,
    },
    {
      q: 'How is the chance to score worked out?',
      a: 'How often a player shoots, times how often his shots go in, adjusted for how many shots tonight\'s opponent allows. A player with few games is pulled toward the league average for his position. Recent form, the opposing goalie and home ice were tested and did not make the numbers more accurate. Even a 45% player goes without a goal more often than not.',
    },
  ];
}

function Pick({ p, first, date }: { p: ScorerPick; first: boolean; date: string }) {
  const size = first ? 72 : 56;
  return (
    <Link href={href(p)} className="grid items-center gap-x-3 gap-y-2 rounded-2xl border p-4 transition-colors hover:bg-[var(--bg-hover)]"
      style={{ ...CARD, gridTemplateColumns: `${size}px minmax(0,1fr) auto`, ...(first ? { borderColor: 'color-mix(in srgb, var(--heat) 35%, transparent)', background: 'linear-gradient(180deg, color-mix(in srgb, var(--heat) 8%, var(--bg-card)), var(--bg-card))' } : {}) }}>
      <span className="relative" style={{ width: size, height: size }}>
        <Headshot src={mugshot(p.id, p.team, date)} name={p.name} team={p.team} size={size} />
        <span className="absolute -bottom-1 -right-1.5 rounded-full border p-0.5" style={{ background: 'var(--bg)', borderColor: 'var(--border-soft)' }}>
          <TeamChip abbrev={p.team} size={first ? 22 : 18} />
        </span>
      </span>
      <span className="min-w-0">
        <span className={`block font-extrabold leading-tight ${first ? 'text-[21px]' : 'text-[18px]'}`} style={{ color: 'var(--text-bright)' }}>{p.name}</span>
        <span className="mt-0.5 flex items-center gap-1 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
          {p.home ? 'vs' : 'at'} <TeamChip abbrev={p.opp} size={16} /> {p.opp} · {time(p.start)} ET
        </span>
      </span>
      <span className="text-right">
        <span className={`block font-black leading-none tabular-nums ${first ? 'text-[38px]' : 'text-[30px]'}`} style={{ color: 'var(--text-bright)', letterSpacing: -1 }}>{pct(p.chance)}</span>
        <span className="text-[10.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>to score</span>
      </span>
      <span className="col-start-2 col-end-4 text-[14px]" style={{ color: 'var(--text)' }}>{p.reason}</span>
    </Link>
  );
}

function GameRow({ g, date }: { g: ScorerGame; date: string }) {
  const [a, ...rest] = g.picks;
  return (
    <li className="border-t first:border-t-0" style={{ borderColor: 'var(--border-soft)' }}>
      <details className="group">
        <summary className="grid min-h-[60px] cursor-pointer list-none items-center gap-2.5 [&::-webkit-details-marker]:hidden" style={{ gridTemplateColumns: '62px 38px minmax(0,1fr) 40px 10px' }}>
          <span>
            <span className="flex items-center gap-1">
              <TeamChip abbrev={g.away} size={24} /><span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>@</span><TeamChip abbrev={g.home} size={24} />
            </span>
            <span className="mt-0.5 block text-[10.5px] font-semibold" style={{ ...MONO, color: 'var(--text-muted)' }}>{time(g.start)} ET</span>
          </span>
          <Headshot src={mugshot(a.id, a.team, date)} name={a.name} team={a.team} size={38} />
          <span className="min-w-0">
            <span className="block text-[15px] font-extrabold leading-tight" style={{ color: 'var(--text-bright)' }}>{a.name}</span>
            <span className="block text-[12px]" style={{ color: 'var(--text-muted)' }}>{a.goals} goals this season</span>
          </span>
          <span className="text-right text-[17px] font-black tabular-nums" style={{ color: 'var(--text-bright)' }}>{pct(a.chance)}</span>
          <span className="text-[12px] transition-transform group-open:rotate-90" style={{ color: 'var(--text-muted)' }} aria-hidden>▶</span>
        </summary>
        <div className="flex flex-wrap gap-1.5 pb-3 text-[12.5px]">
          {rest.map(p => (
            <Link key={p.id} href={href(p)} className="inline-flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2.5 hover:bg-[var(--bg-hover)]" style={{ background: 'var(--bg-raised)' }}>
              <Headshot src={mugshot(p.id, p.team, date)} name={p.name} team={p.team} size={24} />
              {lastName(p.name)} <b className="tabular-nums" style={{ color: 'var(--text-bright)' }}>{pct(p.chance)}</b>
            </Link>
          ))}
        </div>
      </details>
    </li>
  );
}

// Last night's top 10, each marked if he scored: the record, one night at a time.
function LastNight({ n }: { n: NonNullable<RecordSummary['lastNight']> }) {
  const hits = n.top.filter(p => p.scored).length;
  return (
    <div className="flex flex-wrap gap-1.5 pb-3 text-[12px]">
      <span className="py-1 pr-1" style={{ color: 'var(--text-muted)' }}>{monthLabel(n.date)}: {hits} of our top {n.top.length} scored</span>
      {n.top.map(p => (
        <span key={p.id} className="rounded-full px-2.5 py-1" style={{ background: 'var(--bg-raised)', boxShadow: p.scored ? 'inset 0 0 0 1px var(--green)' : undefined, color: p.scored ? 'var(--text-bright)' : undefined }}>
          {lastName(p.name)}{p.scored ? ' ✓' : ''}
        </span>
      ))}
    </div>
  );
}

const monthLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function ScorersBody({ v, record }: { v: ScorersView; record: RecordSummary }) {
  const label = new Date(`${v.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5 px-1 pb-20 pt-2">
      <header>
        <p className="text-[11px] font-bold uppercase" style={{ ...MONO, color: 'var(--heat)', letterSpacing: 1.3 }}>
          {v.games.length ? `${label} · ${v.games.length} ${v.games.length === 1 ? 'game' : 'games'} tonight` : label}
        </p>
        <h1 className="mt-1 text-[32px] font-black leading-[1.05]" style={{ color: 'var(--text-bright)', letterSpacing: -1 }}>Who scores tonight</h1>
        <p className="mt-1.5 text-[14px]" style={{ color: 'var(--text-muted)' }}>The NHL players most likely to score at least one goal.</p>
      </header>

      {v.pending ? (
        <p className="rounded-2xl border p-4 text-[14px]" style={CARD}>Tonight&apos;s chances are being calculated. Check back in a few minutes.</p>
      ) : v.games.length === 0 ? (
        <p className="rounded-2xl border p-4 text-[14px]" style={CARD}>No NHL games tonight. The next slate shows up here on game day.</p>
      ) : (
        <>
          <section className="flex flex-col gap-2.5" aria-label="Top picks">
            {v.top.map((p, i) => <Pick key={p.id} p={p} first={i === 0} date={v.date} />)}
          </section>

          <section className="flex items-center gap-3 rounded-2xl border px-4 py-3 text-[13.5px]" style={CARD}>
            <b className="shrink-0 text-[24px] font-black" style={{ color: 'var(--green)' }}>{record.topTenPct}%</b>
            <span>Our top 10 scored {record.topTenPct}% of the time since {record.sinceLabel}. An average player scores in {record.basePct}% of games.</span>
          </section>

          <section>
            <h2 className="text-[19px] font-extrabold" style={{ color: 'var(--text-bright)' }}>Most likely scorer in every game</h2>
            <p className="mt-0.5 text-[13px]" style={{ color: 'var(--text-muted)' }}>Tap a game for the next names.</p>
            <ul className="mt-3 rounded-2xl border px-4" style={CARD}>
              {v.games.map(g => <GameRow key={g.id} g={g} date={v.date} />)}
            </ul>
          </section>
        </>
      )}

      {scorersFaq(record).map((f, i) => (
        <details key={f.q} className="rounded-2xl border px-4" style={CARD}>
          <summary className="flex min-h-[46px] cursor-pointer items-center text-[14px] font-bold" style={{ color: 'var(--text-bright)' }}>{f.q}</summary>
          <p className="pb-3 text-[13px]">{f.a}</p>
          {i === 0 && record.lastNight && <LastNight n={record.lastNight} />}
        </details>
      ))}
      <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
        A fan&apos;s guide to tonight&apos;s games, not betting advice. No odds, no sportsbooks. Lineups are taken from each team&apos;s last game.
      </p>
    </div>
  );
}
