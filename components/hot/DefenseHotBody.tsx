import { SectionHeading, SectionLink } from '@/components/ds';
import { relText, MIN_TOI_SEC, WINDOW, type DefenseView } from '@/lib/defense';
import { BadgeLegend, RankingBoard, RankingTabs } from '@/components/ranking/RankingBoard';
import { defenseEntries, mugshot } from '@/lib/ranking-board';

export const DEFENSE_FAQ = [
  { q: 'How is defense measured?', a: `Shot attempts against while a skater is on the ice at 5-on-5 (goals, shots on goal, missed and blocked shots), per minute, against his own team with him on the bench, over his last ${WINDOW} games. "22% fewer" means opponents shoot 22% less often when he is out there.` },
  { q: 'Why against his own team?', a: 'A skater on a strong team faces fewer shots whoever he is. Comparing him with his own teammates in the same games takes the team, the opponents and the goalie out of it.' },
  { q: 'Why are some forwards near the top?', a: 'The best defense is having the puck. A line that keeps it in the other end gives up few shots, so puck-dominant forwards rank high too. It measures what happens on the ice, not who blocks shots.' },
];

export function DefenseHotBody({ view, updated, attackRanks }: { view: DefenseView | null; updated: string; attackRanks?: Record<number, number> }) {
  const rows = view?.rows ?? [];
  const leader = rows[0];
  const l = leader ? relText(leader.rel) : null;
  return (
    <div className="flex flex-col gap-10 pb-20 lg:gap-14 lg:pb-0">
      <section data-section="defense" className="flex flex-col gap-4">
        <SectionHeading
          as="h1" size="page"
          kicker={`DEFENSE · LAST ${WINDOW} GAMES · ${updated}`}
          title="The best defensive players in the NHL right now."
          sub={leader && l
            ? `Every skater by how much less the opponent shoots while he is on the ice at 5-on-5, against his own team without him. ${leader.name} leads: ${l.pct}% fewer shot attempts against.`
            : 'Every skater by how much less the opponent shoots while he is on the ice, against his own team without him.'}
          right={<SectionLink href="/hot">Hottest scorers</SectionLink>}
        />
        <div className="flex max-w-[720px] flex-col gap-4">
        <RankingTabs active="defense" />
        {!rows.length ? (
          <p className="rounded-xl border p-6 text-sm" style={{ background: 'var(--bg-card)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>The defensive ranking is being built. Check back after the next game night.</p>
        ) : (
          <RankingBoard kind="defense" entries={defenseEntries(rows, attackRanks)} pool={rows.length} />
        )}
        <BadgeLegend kind="defense" photo={rows[0] ? mugshot(rows[0].playerId) : null} />
        </div>
        <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
          Skaters with {WINDOW} games and at least {MIN_TOI_SEC / 60} minutes at 5-on-5 in them, who played in the last week. Source: NHL play-by-play and shift charts.
        </p>
      </section>

      <section data-section="faq">
        <SectionHeading kicker="ABOUT THIS RANKING" title="Questions, answered." right={<SectionLink href="/hot/goalies">Hottest goalies</SectionLink>} />
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {DEFENSE_FAQ.map(f => (
            <div key={f.q} className="rounded-xl border px-5 py-4" style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}>
              <h2 className="mb-1.5 text-[15px] font-extrabold" style={{ color: 'var(--text-bright)' }}>{f.q}</h2>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text)' }}>{f.a}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
