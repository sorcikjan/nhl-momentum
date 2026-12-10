import { SectionHeading, SectionLink } from '@/components/ds';
import { BadgeLegend, RankingBoard, RankingTabs } from '@/components/ranking/RankingBoard';
import { RECENT_STARTS, goalsSavedText, svPctText, type GoalieHotView } from '@/lib/goalie-hot-view';
import { goalieEntries, mugshot } from '@/lib/ranking-board';

export const GOALIE_HOT_FAQ = [
  { q: 'How are goalies ranked?', a: `By goals saved over each goalie's last ${RECENT_STARTS} starts: how many more goals he kept out than a league-average goalie would have, facing the same shots. Relief appearances don't count, and a goalie needs at least three starts in the last 30 days to be listed.` },
  { q: 'Why goals saved and not save percentage?', a: 'Save percentage treats a 20-shot night like a 40-shot night. Goals saved counts the work: stopping .950 on 40 shots a night saves twice as many goals as on 20. Save percentage is still shown under each name.' },
  { q: 'What does "season" mean?', a: "The same number for his whole season, scaled to five starts. +6.8 now against +1.2 for the season means a goalie on a run, well above his normal; +4 against +4 is simply a very good goalie." },
];

export function GoalieHotBody({ view, updated }: { view: GoalieHotView; updated: string }) {
  const { rows, leagueSvPct } = view;
  const leader = rows[0];
  return (
    <div className="flex flex-col gap-10 pb-20 lg:gap-14 lg:pb-0">
      <section data-section="goalies" className="flex flex-col gap-4">
        <SectionHeading
          as="h1" size="page"
          kicker={`GOALIE RANKING · LAST ${RECENT_STARTS} STARTS · ${updated}`}
          title="The hottest goalies in the NHL right now."
          sub={leader && leagueSvPct != null
            ? `Every goalie by goals saved over his last ${RECENT_STARTS} starts: goals kept out beyond what an average goalie (${svPctText(leagueSvPct)}) stops on the same shots. ${leader.name} leads with ${goalsSavedText(leader.goalsSaved)}.`
            : `Every goalie by goals saved over his last ${RECENT_STARTS} starts.`}
          right={<SectionLink href="/hot">Hottest players</SectionLink>}
        />
        <div className="flex max-w-[720px] flex-col gap-4">
          <RankingTabs active="goalies" />
          {!rows.length || leagueSvPct == null ? (
            <p className="rounded-xl border p-6 text-sm" style={{ background: 'var(--bg-card)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>Not enough starts yet this season.</p>
          ) : (
            <RankingBoard kind="goalies" entries={goalieEntries(rows)} pool={rows.length} />
          )}
          <BadgeLegend kind="goalies" photo={rows[0] ? mugshot(rows[0].playerId) : null} />
        </div>
      </section>

      <section data-section="faq">
        <SectionHeading kicker="ABOUT THIS LIST" title="Questions, answered." right={<SectionLink href="/hot/defense">Best defense</SectionLink>} />
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {GOALIE_HOT_FAQ.map(f => (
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
