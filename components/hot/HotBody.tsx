import { PlayerList, SectionHeading, SectionLink, TeamChip } from '@/components/ds';
import { BadgeLegend, RankingTabs } from '@/components/ranking/RankingBoard';
import { HeatBoardFilter } from '@/components/ranking/HeatBoardFilter';
import { attackEntries } from '@/lib/ranking-board';
import ShareButton from '@/components/ui/ShareButton';
import { heatColor } from '@/lib/heat';
import type { HotView } from '@/lib/hot-view';
import { hotShareText } from '@/lib/share';
import Link from 'next/link';
import { latestWeek } from '@/lib/hot-week';

export const HEAT_FAQ = [
  { q: 'What is Heat?', a: "Heat ranks players by how often they score right now: minutes on ice per point over their last five games. \"A point every 9 min\" is an elite run; most regulars need 20 to 30 minutes. Fewer minutes is hotter. It is recalculated after every game." },
  { q: 'How is Heat different from season stats?', a: 'Season totals tell you who has been good. Heat tells you who is good right now. A player can lead the league in points and be cooling off, or sit outside the top 100 and be the hottest player of the week.' },
  { q: 'Who counts?', a: 'Skaters who played at least three of their team\'s last five games and have a meaningful sample this season. Goalies are ranked separately, by goals saved against an average goalie.' },
];

// Heat page: the same building blocks as the homepage (SectionHeading,
// LeaderCard, PlayerRow), top to bottom in the order a visitor asks:
// what is this, who leads, who's moving, who's hot on my team, everyone else.
export function HotBody({ view, updated }: { view: HotView; updated: string }) {
  const { leader, top, heatingUp, coolingOff, teams } = view;
  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-10 pb-20 lg:gap-14 lg:pb-0">
      <section data-section="index" className="flex flex-col gap-4">
        <SectionHeading
          as="h1" size="page"
          kicker={`NHL HEAT INDEX · LAST 5 GAMES · ${updated}`}
          title="The hottest players in the NHL right now."
          sub="Heat ranks every skater by how often he scores right now: minutes on ice per point over his last five games. Fewer is hotter. Recalculated after every game night."
          right={leader ? <ShareButton path="/hot" text={hotShareText([{ name: `${leader.first} ${leader.last}`, heat: leader.heat }, ...top.slice(0, 2).map(p => ({ name: p.name, heat: p.valueHeat ?? 0 }))])} /> : undefined}
        />
        {view.updated && (
          <p className="flex items-center gap-2 self-start rounded-full border px-3 py-1 text-[12px]" style={{ borderColor: 'var(--border-soft)', color: 'var(--text-muted)' }}>
            <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: '#3ecf8e' }} />{view.updated}
          </p>
        )}
        <div className="flex flex-col gap-4">
          <RankingTabs active="attack" />
          {!leader ? (
            <p className="rounded-xl border p-6 text-sm" style={{ background: 'var(--bg-card)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>Not enough games yet this season.</p>
          ) : (
            <HeatBoardFilter entries={attackEntries(view)} />
          )}
        </div>
      </section>

      {(heatingUp.length > 0 || coolingOff.length > 0) && (
        <section data-section="movers" className="flex flex-col gap-10">
          <div>
            <SectionHeading as="h2" kicker="BREAKING OUT · L5 VS SEASON PACE" title="Heating up." sub="Furthest above their own season pace." />
            <PlayerList rows={heatingUp} />
          </div>
          <div>
            <SectionHeading as="h2" kicker="COOLING OFF · L5 VS SEASON PACE" title="Going cold." sub="Furthest below their own season pace." />
            <PlayerList rows={coolingOff} />
          </div>
        </section>
      )}

      {teams.length > 0 && (
        <section data-section="teams">
          <SectionHeading kicker="ALL 32 TEAMS" title="Who's hot on every team." sub="Each team's hottest skater right now." right={<SectionLink href="/hot/teams">Hottest teams</SectionLink>} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {teams.map(t => (
              <Link key={t.team} href={t.row.href} className="flex min-h-[52px] items-center gap-2.5 rounded-xl border px-3 py-2 transition-colors hover:bg-[var(--bg-hover)]" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-soft)' }}>
                <TeamChip abbrev={t.team} size={26} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[13px] font-bold" style={{ color: 'var(--text-bright)' }}>{t.row.name}</span>
                  <span className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>{t.teamName || t.team} · {t.row.l5}</span>
                </span>
                <span className="text-lg font-extrabold tabular-nums" style={{ color: heatColor(t.row.valueHeat ?? 0) }}>{t.row.value}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <BadgeLegend kind="attack" photo={leader?.photo} />

      <section data-section="faq">
        <SectionHeading kicker="ABOUT HEAT" title="Questions, answered." right={<span className="flex gap-4"><SectionLink href={`/hot/week/${latestWeek()}`}>This week&apos;s hot &amp; cold</SectionLink><SectionLink href="/hot/defense">Best defense</SectionLink><SectionLink href="/hot/goalies">Hottest goalies</SectionLink></span>} />
        <div className="grid grid-cols-1 gap-3">
          {HEAT_FAQ.map(f => (
            <div key={f.q} className="rounded-xl border px-5 py-4" style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}>
              <h3 className="mb-1.5 text-[15px] font-extrabold" style={{ color: 'var(--text-bright)' }}>{f.q}</h3>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text)' }}>{f.a}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
