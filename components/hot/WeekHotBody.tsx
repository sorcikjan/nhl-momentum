import Link from 'next/link';
import { Headshot, SectionHeading, SectionLink, TeamChip } from '@/components/ds';
import { AUTHOR } from '@/lib/articles';
import { COLD_MIN_PPG, MIN_GAMES, mugshot, weekLabel, type WeekGoalie, type WeekSkater, type WeekTeam, type WeekView } from '@/lib/hot-week';

const MONO = { fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' } as const;
const CARD = { background: 'var(--bg-card)', borderColor: 'var(--border-soft)' } as const;
const BAR_MAX = 3; // points a game at full width
const pg = (n: number) => n.toFixed(2);
const sv = (n: number | null) => (n == null ? '—' : n.toFixed(3).replace(/^0/, ''));

// Two bars: this week's points a game against his season's, so "11 points" reads
// as unusual (or not) without knowing the player.
function Bars({ s, color }: { s: WeekSkater; color: string }) {
  const w = (v: number) => `${Math.round((Math.min(v, BAR_MAX) / BAR_MAX) * 100)}%`;
  return (
    <span className="flex w-full max-w-[300px] flex-col gap-1 text-[11px] tabular-nums" style={MONO}>
      <span className="flex items-center gap-2" style={{ color: 'var(--text)' }}>
        <span className="w-[64px] shrink-0">This week</span>
        <span className="relative h-2 flex-1 rounded-full" style={{ background: 'var(--border)' }}>
          <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: w(s.perGame), background: color }} />
        </span>
        <span className="w-[34px] shrink-0 text-right">{pg(s.perGame)}</span>
      </span>
      <span className="flex items-center gap-2" style={{ color: 'var(--text-muted)' }}>
        <span className="w-[64px] shrink-0">Season</span>
        <span className="relative h-2 flex-1 rounded-full" style={{ background: 'var(--border)' }}>
          <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: w(s.seasonPerGame), background: 'var(--text-dim)' }} />
        </span>
        <span className="w-[34px] shrink-0 text-right">{pg(s.seasonPerGame)}</span>
      </span>
    </span>
  );
}

function SkaterCard({ s, monday, color }: { s: WeekSkater; monday: string; color: string }) {
  return (
    <Link href={s.href} className="flex items-center gap-3 rounded-xl border px-3 py-3 transition-colors hover:bg-[var(--bg-hover)] lg:px-4" style={CARD}>
      <Headshot src={mugshot(s.id, s.team, monday)} name={s.name} team={s.team} size={44} />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="truncate text-[15px] font-bold" style={{ color: 'var(--text-bright)' }}>
          {s.name} <span className="text-[12px] font-normal" style={{ color: 'var(--text-muted)' }}>{s.team} · {s.pos}</span>
        </span>
        <Bars s={s} color={color} />
        <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>{s.note}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
        <span className="text-[30px] font-extrabold leading-none tabular-nums" style={{ color }}>{s.points}</span>
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>points in {s.gp}</span>
        <span className="text-[11px] tabular-nums" style={{ ...MONO, color: 'var(--text-dim)' }}>{s.goals} G · {s.assists} A</span>
      </span>
    </Link>
  );
}

function GoalieCard({ g, label, color, monday }: { g: WeekGoalie; label: string; color: string; monday: string }) {
  return (
    <Link href={g.href} className="flex flex-col gap-2 rounded-xl border px-4 py-4 transition-colors hover:bg-[var(--bg-hover)]" style={CARD}>
      <span className="text-[11px] font-semibold uppercase" style={{ ...MONO, color, letterSpacing: 1 }}>{label}</span>
      <span className="flex items-center gap-2">
        <Headshot src={mugshot(g.id, g.team, monday)} name={g.name} team={g.team} size={32} />
        <span className="truncate text-[15px] font-bold" style={{ color: 'var(--text-bright)' }}>{g.name} <span className="text-[12px] font-normal" style={{ color: 'var(--text-muted)' }}>{g.team}</span></span>
      </span>
      <span className="text-[28px] font-extrabold leading-none tabular-nums" style={{ color }}>{sv(g.savePct)}</span>
      <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
        save percentage in {g.starts} starts ({g.record}) · season {sv(g.seasonSavePct)}
      </span>
    </Link>
  );
}

function TeamList({ teams, label, color }: { teams: WeekTeam[]; label: string; color: string }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border px-4 py-4" style={CARD}>
      <span className="text-[11px] font-semibold uppercase" style={{ ...MONO, color, letterSpacing: 1 }}>{label}</span>
      {teams.map(t => (
        <Link key={t.id} href={t.href} className="flex min-h-[40px] items-center gap-2.5 text-[14px] hover:underline">
          {t.abbrev && <TeamChip abbrev={t.abbrev} size={24} />}
          <span className="flex-1 truncate font-semibold" style={{ color: 'var(--text-bright)' }}>{t.common}</span>
          <span className="tabular-nums" style={{ ...MONO, color: 'var(--text)' }}>{t.record}</span>
          <span className="w-[52px] text-right tabular-nums" style={{ ...MONO, color: 'var(--text-muted)' }}>{t.gf}–{t.ga}</span>
        </Link>
      ))}
    </div>
  );
}

export function WeekHotBody({ v, weeks }: { v: WeekView; weeks: string[] }) {
  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-10 pb-20 lg:pb-0">
      <section className="flex flex-col gap-3">
        <SectionHeading
          as="h1" size="page"
          kicker={`HOT & COLD · WEEK OF ${v.label.toUpperCase()}`}
          title={`Who heated up and who went cold in the NHL, ${v.label}`}
          sub={v.lede}
        />
        <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
          By <Link href={AUTHOR.path} className="hover:underline">{AUTHOR.name}</Link> · Games from {v.label}
        </p>
      </section>

      {v.hot.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionHeading as="h2" kicker="HEATING UP" title="The hottest players this week." sub="Most points this week, against their own season." />
          {v.hot.map(s => <SkaterCard key={s.id} s={s} monday={v.monday} color="var(--heat)" />)}
        </section>
      )}

      {v.cold.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionHeading as="h2" kicker="GOING COLD" title="Scorers who went quiet." sub={`Furthest below their season scoring (${COLD_MIN_PPG}+ points a game).`} />
          {v.cold.map(s => <SkaterCard key={s.id} s={s} monday={v.monday} color="var(--cold)" />)}
        </section>
      )}

      {(v.bestGoalie || v.worstGoalie) && (
        <section className="flex flex-col gap-2">
          <SectionHeading as="h2" kicker="GOALIES" title="Best and worst in net." right={<SectionLink href="/hot/goalies">Hottest goalies</SectionLink>} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {v.bestGoalie && <GoalieCard g={v.bestGoalie} label="Best week" color="var(--heat)" monday={v.monday} />}
            {v.worstGoalie && <GoalieCard g={v.worstGoalie} label="Roughest week" color="var(--cold)" monday={v.monday} />}
          </div>
        </section>
      )}

      {v.bestTeams.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionHeading as="h2" kicker="TEAMS" title="Who won the week." right={<SectionLink href="/hot/teams">Hottest teams</SectionLink>} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <TeamList teams={v.bestTeams} label="Best weeks" color="var(--heat)" />
            <TeamList teams={v.worstTeams} label="Worst weeks" color="var(--cold)" />
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3 border-t pt-6" style={{ borderColor: 'var(--border-soft)' }}>
        <h2 className="text-[15px] font-bold" style={{ color: 'var(--text-bright)' }}>Other weeks</h2>
        <nav className="flex flex-wrap gap-2">
          {weeks.slice(0, 8).map(w => (
            <Link key={w} href={`/hot/week/${w}`} aria-current={w === v.monday ? 'page' : undefined}
              className="inline-flex min-h-[40px] items-center rounded-full border px-3.5 text-[13px]"
              style={w === v.monday ? { background: 'var(--bg-hover)', borderColor: 'var(--border)', color: 'var(--text-bright)' } : { borderColor: 'var(--border-soft)', color: 'var(--text)' }}>
              {weekLabel(w)}
            </Link>
          ))}
        </nav>
        <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          Skaters with at least {MIN_GAMES} games that week; goalies with at least 2 starts. Season numbers are as of the end of the week.
          For who&apos;s hot today, see the <Link href="/hot" className="underline">Heat index</Link>: points per minute on ice over each
          player&apos;s last five games, as one number from 0 to 100 (<Link href="/about#heat" className="underline">how it works</Link>).
          Source: NHL game data.
        </p>
      </section>
    </div>
  );
}
