import { SectionHeading, SectionLink, TeamChip } from '@/components/ds';
import { RECENT_STARTS, goalsSavedText, svPctText, type GoalieHotRow, type GoalieHotView } from '@/lib/goalie-hot-view';
import Link from 'next/link';

const MONO = { fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' } as const;

export const GOALIE_HOT_FAQ = [
  { q: 'How are goalies ranked?', a: `By goals saved over each goalie's last ${RECENT_STARTS} starts: how many more goals he kept out than a league-average goalie would have, facing the same shots. Relief appearances don't count, and a goalie needs at least three starts in the last 30 days to be listed.` },
  { q: 'Why goals saved and not save percentage?', a: 'Save percentage treats a 20-shot night like a 40-shot night. Goals saved counts the work: stopping .950 on 40 shots a night saves twice as many goals as on 20. Save percentage is still shown under each name.' },
  { q: 'What does "season" mean?', a: "The same number for his whole season, scaled to five starts. +6.8 now against +1.2 for the season means a goalie on a run, well above his normal; +4 against +4 is simply a very good goalie." },
];

// Goals-saved bar centred on zero (an average goalie), −8 to +8: right of the
// centre line he is saving goals, left of it he is letting extra ones in.
const SPAN = 8;
const tone = (v: number | null) => v == null || Math.abs(v) < 0.05 ? 'var(--text-muted)' : v > 0 ? 'var(--rise)' : 'var(--cold)';

function GoalsBar({ v }: { v: number }) {
  const w = (Math.min(Math.abs(v), SPAN) / SPAN) * 50;
  return (
    <span className="relative block h-1.5 w-full max-w-[260px] rounded-full lg:max-w-[520px]" style={{ background: 'var(--border)' }}>
      <span className="absolute inset-y-0 rounded-full" style={{ left: v >= 0 ? '50%' : `${50 - w}%`, width: `${w}%`, background: tone(v) }} />
      <span aria-hidden className="absolute -top-1 h-3.5 w-px" style={{ left: '50%', background: 'var(--text-muted)' }} />
    </span>
  );
}

function GoalieRow({ g }: { g: GoalieHotRow }) {
  return (
    <Link href={g.href} className="flex min-h-[64px] items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors hover:bg-[var(--bg-hover)] lg:px-4"
      style={{ background: 'var(--bg-card)', borderColor: 'var(--border-soft)' }}>
      <span className="w-6 shrink-0 text-right text-sm font-bold tabular-nums" style={{ ...MONO, color: 'var(--text-muted)' }}>{g.rank}</span>
      <TeamChip abbrev={g.team} size={30} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-[14px] font-bold" style={{ color: 'var(--text-bright)' }}>{g.name}</span>
        <GoalsBar v={g.goalsSaved} />
        <span className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {[`${svPctText(g.svPct)} save %`, `${g.starts} starts ${g.record}`, g.gaa != null && `${g.gaa.toFixed(2)} GAA`].filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
        <span className="text-xl font-extrabold tabular-nums" style={{ color: tone(g.goalsSaved) }}>{goalsSavedText(g.goalsSaved)}</span>
        <span className="text-[11px] tabular-nums" style={{ ...MONO, color: 'var(--text-muted)' }}>
          {g.seasonGoalsSaved != null ? `season ${goalsSavedText(g.seasonGoalsSaved)}` : 'goals saved'}
        </span>
      </span>
    </Link>
  );
}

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
            ? `Every goalie by goals saved over his last ${RECENT_STARTS} starts: goals kept out beyond what an average goalie (${svPctText(leagueSvPct)}) stops on the same shots. ${leader.name} leads with ${goalsSavedText(leader.goalsSaved)}. On each bar, the centre line is an average goalie.`
            : `Every goalie by goals saved over his last ${RECENT_STARTS} starts.`}
          right={<SectionLink href="/hot">Hottest players</SectionLink>}
        />
        {!rows.length || leagueSvPct == null ? (
          <p className="rounded-xl border p-6 text-sm" style={{ background: 'var(--bg-card)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>Not enough starts yet this season.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {rows.map(g => <GoalieRow key={g.playerId} g={g} />)}
          </div>
        )}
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
