import Link from 'next/link';
import { Headshot, PlayerList, SectionHeading, SectionLink, TeamChip } from '@/components/ds';
import type { HeatLeader } from '@/lib/home';
import type { PlayerRowData } from '@/lib/player-row';
import { minText, pointEvery } from '@/lib/heat';
import { RANK_KINDS } from '@/lib/ranking-board';
import { RankBadge, RankIcon } from '@/components/ranking/RankBadge';
import { teamColor } from '@/lib/team-colors';
import { MONO, timeET } from './format';

function Chip({ children, accent = false }: { children: React.ReactNode; accent?: boolean }) {
  return (
    <span className="rounded-lg px-2.5 py-1.5 text-[13px] font-bold" style={{ ...MONO, background: 'var(--bg-raised)', color: accent ? 'var(--heat)' : 'var(--text-bright)' }}>
      {children}
    </span>
  );
}

export function LeaderCard({ p }: { p: HeatLeader }) {
  // The value with its context: his own season, in the same unit.
  const season = p.seasonPpm ? ` · season ${minText(p.seasonPpm)}` : '';
  return (
    <Link
      href={p.href}
      className="relative flex flex-col gap-5 overflow-hidden rounded-2xl border p-6 lg:p-8"
      style={{ background: `linear-gradient(155deg, ${teamColor(p.team).bg}88 0%, var(--bg-card) 55%)`, borderColor: 'rgba(255, 90, 36, 0.33)', boxShadow: '0 0 40px rgba(255, 90, 36, 0.13)' }}
    >
      <span className="absolute right-4 top-4 rounded-full border px-2.5 py-1 text-[10px] font-bold lg:right-6 lg:top-6" style={{ ...MONO, color: 'var(--heat)', background: 'var(--bg)', borderColor: 'rgba(255, 90, 36, 0.4)', letterSpacing: 1.4 }}>
        #1 · HOTTEST RIGHT NOW
      </span>
      <span className="flex items-center gap-3"><Headshot src={p.photo} name={`${p.first} ${p.last}`} team={p.team} size={72} /><TeamChip abbrev={p.team} size={36} /></span>
      <div>
        <div className="font-extrabold leading-none" style={{ fontSize: 'clamp(34px, 5vw, 52px)', letterSpacing: '-0.036em', color: 'var(--text-bright)' }}>
          {p.first} <span style={{ color: 'var(--heat)' }}>{p.last}</span>
        </div>
        <div className="mt-2 text-[13px]" style={{ color: 'var(--text)' }}>{[p.pos, p.teamName].filter(Boolean).join(' · ')}</div>
      </div>
      <div className="flex flex-wrap items-center gap-5 lg:gap-6">
        {/* His place, not his value (agreed 2026-12-09): the /hot leader's badge. */}
        <span className="relative shrink-0" style={{ width: 104, height: 96 }}>
          <RankBadge kind="attack" rank={1} size={96} />
          <span className="absolute flex items-center justify-center rounded-full" style={{ right: -2, bottom: -2, width: 34, height: 34, background: RANK_KINDS.attack.color, border: '3px solid var(--bg-card)' }}>
            <RankIcon kind="attack" size={17} color="#0a0b0f" stroke={2.4} />
          </span>
        </span>
        <div className="flex flex-1 flex-col gap-2.5" style={{ minWidth: 200 }}>
          <div className="text-[10px] font-bold" style={{ ...MONO, color: 'var(--text-muted)', letterSpacing: 1.4 }}>LAST {p.games} GAMES</div>
          <div className="flex flex-wrap gap-2">
            <Chip>{p.goals} G</Chip>
            <Chip>{p.assists} A</Chip>
            <Chip accent>{p.goals + p.assists} PTS</Chip>
          </div>
          <span className="text-[13px]" style={{ color: 'var(--text)' }}>
            <b style={{ color: 'var(--text-bright)' }}>{pointEvery(p.ppm)}</b>{season}
          </span>
          {p.tonight && (
            <span className="text-[13px] font-bold" style={{ color: 'var(--heat)' }}>
              Tonight vs {p.tonight.opponent}{p.tonight.time ? `, ${timeET(p.tonight.time)}` : ''} →
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

// One number per row (9 Dec 2026: rows showed "+141%" next to "8 min" and
// nobody could tell which mattered). Rising and falling rows compare him with
// his own season in the same unit; no points in five games says just that,
// instead of "—" and "−100%". The row data stays as is: share cards use it.
const one = (r: PlayerRowData): PlayerRowData => ({ ...r, chip: null });
const vsSeason = (r: PlayerRowData): PlayerRowData => ({
  ...r, chip: null, l5: r.l5.split(' · ')[0],
  ...(r.points === 0
    ? { value: '0 pts', valueSub: `season ${r.seasonValue ?? '—'}`, valueHeat: null }
    : { valueSub: r.seasonValue ? `season ${r.seasonValue}` : r.valueSub }),
});

// The USP: who's hot, what they did, and who is rising or falling. Every list
// is the same PlayerRow.
export function HeatHero({ leader, leaders, heatingUp, coolingOff }: {
  leader: HeatLeader | null; leaders: PlayerRowData[]; heatingUp: PlayerRowData[]; coolingOff: PlayerRowData[];
}) {
  if (!leader) return null;
  return (
    <section data-section="heat" className="flex flex-col gap-6 lg:gap-8">
      <div>
        <SectionHeading
          as="h1"
          size="feature"
          kicker="HEAT · LAST 5 GAMES"
          title="Who's hot in the NHL right now."
          sub={<>Heat ranks every player by how often he scores right now: minutes on ice per point over his last five games, recalculated after every game. {leader.first} {leader.last} leads with {pointEvery(leader.ppm)}. <Link href="/welcome" className="font-semibold" style={{ color: 'var(--heat)' }}>How Heat works</Link></>}
          right={<SectionLink href="/hot">Full Heat rankings</SectionLink>}
        />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr] lg:gap-6">
          <LeaderCard p={leader} />
          <PlayerList rows={leaders.map(one)} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div>
          <SectionHeading as="h3" kicker="BREAKING OUT · L5 VS SEASON PACE" title="Heating up." sub="Scoring far more often than their own season." right={<SectionLink href="/hot">See all</SectionLink>} />
          <PlayerList rows={heatingUp.map(vsSeason)} />
        </div>
        <div>
          <SectionHeading as="h3" kicker="COOLING OFF · L5 VS SEASON PACE" title="Going cold." sub="Scoring far less often than their own season." right={<SectionLink href="/hot">See all</SectionLink>} />
          <PlayerList rows={coolingOff.map(vsSeason)} />
        </div>
      </div>
    </section>
  );
}
