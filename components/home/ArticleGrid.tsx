import Link from 'next/link';
import { img } from '@/lib/img';
import { SectionHeading, SectionLink } from '@/components/ds';
import type { GameStoryCard, NightStory } from '@/lib/stories';
import type { Moment } from '@/lib/moments';
import { BestGoals } from './BestGoals';
import { MONO } from './format';

// A big night (12+ games) stays a summary, not a table of scores.
const SCORE_CHIPS = 6;
// The night: cover, headline, dek and every score of the night. Side by
// side when it has the row to itself, stacked when it shares one.
function NightCard({ n, stacked = false, className = '' }: { n: NightStory; stacked?: boolean; className?: string }) {
  return (
    <article className={`grid overflow-hidden rounded-2xl border ${stacked ? '' : 'lg:grid-cols-2'} ${className}`} style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}>
      {/* The cover is 16:9 at every width — stretched taller it crops the logos and the star */}
      <Link href={n.href} className={`relative block aspect-video ${stacked ? '' : 'lg:self-center'}`} style={{ background: 'var(--bg-raised)' }} aria-label={n.title}>
        {n.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img(n.image, 720)} alt="" className="absolute inset-0 h-full w-full object-cover" />
        )}
      </Link>
      <div className="flex flex-col gap-3.5 p-5 lg:px-7 lg:py-6">
        <div className="text-[10px] font-bold" style={{ ...MONO, color: 'var(--heat)', letterSpacing: 1.4 }}>{n.kicker}</div>
        <h3 className="text-2xl font-extrabold leading-tight lg:text-[30px]" style={{ color: 'var(--text-bright)', letterSpacing: '-0.03em', textWrap: 'pretty' }}>
          <Link href={n.href}>{n.title}</Link>
        </h3>
        {n.dek && <p className="text-[15px] leading-relaxed" style={{ color: 'var(--text)' }}>{n.dek}</p>}
        {n.scores.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {n.scores.slice(0, SCORE_CHIPS).map(s => (
              <Link key={s.href} href={s.href} className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold transition-colors hover:bg-[var(--bg-hover)]" style={{ ...MONO, background: 'var(--bg)', borderColor: 'var(--border)' }}>
                <span style={{ color: s.awayScore > s.homeScore ? 'var(--text-bright)' : 'var(--text-muted)' }}>{s.away} {s.awayScore}</span>
                <span style={{ color: 'var(--text-muted)' }}>·</span>
                <span style={{ color: s.homeScore > s.awayScore ? 'var(--text-bright)' : 'var(--text-muted)' }}>{s.homeScore} {s.home}</span>
              </Link>
            ))}
            {n.scores.length > SCORE_CHIPS && (
              <Link href={n.href} className="inline-flex min-h-[30px] items-center rounded-lg px-2 text-[11px] font-bold" style={{ ...MONO, color: 'var(--heat)' }}>+{n.scores.length - SCORE_CHIPS} more</Link>
            )}
          </div>
        )}
        <div className="mt-auto pt-1">
          <Link href={n.href} className="text-xs font-bold" style={{ ...MONO, color: 'var(--heat)', letterSpacing: 0.5 }}>READ THE NIGHT →</Link>
        </div>
      </div>
    </article>
  );
}

// One game as a headline line: small cover, kicker, headline (compact
// homepage, 2026-12-21: three big cards were two phone screens).
function GameLine({ g }: { g: GameStoryCard }) {
  return (
    <Link href={g.href} className="flex min-h-[64px] items-center gap-3 px-3 py-2.5 transition-colors hover:bg-[var(--bg-hover)]">
      <span className="relative block h-[54px] w-[96px] shrink-0 overflow-hidden rounded-lg" style={{ background: 'var(--bg-raised)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img(g.image, 200)} alt={g.score} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[10px] font-bold" style={{ ...MONO, color: 'var(--heat)', letterSpacing: 1.2 }}>{g.kicker}</span>
        <span className="text-[15px] font-bold leading-snug" style={{ color: 'var(--text-bright)', textWrap: 'pretty' }}>{g.title}</span>
      </span>
    </Link>
  );
}

// Last night in stories: the night recap, its best goals (clips), then the
// best games as headline lines, each linking to its game page.
export function ArticleGrid({ night, games, moments = [] }: { night: NightStory | null; games: GameStoryCard[]; moments?: Moment[] }) {
  if (!night) return null;
  return (
    <section data-section="stories" className="flex flex-col gap-3.5">
      <SectionHeading kicker={`STORIES · ${night.scores.length} GAME${night.scores.length === 1 ? '' : 'S'}`} title="The night in stories." sub="What happened, told through the numbers." size="feature" right={<SectionLink href="/recaps">All stories</SectionLink>} />
      <NightCard n={night} />
      {games.length > 0 && (
        <div className="flex flex-col divide-y overflow-hidden rounded-2xl border" style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}>
          {games.map(g => <div key={g.id} style={{ borderColor: 'var(--border-soft)' }}><GameLine g={g} /></div>)}
        </div>
      )}
      <BestGoals moments={moments} />
    </section>
  );
}
