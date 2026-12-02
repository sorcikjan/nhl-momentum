import Link from 'next/link';
import { SectionHeading } from '@/components/ds';
import { Headshot } from '@/components/ds/Headshot';
import { playerUrl } from '@/lib/urls';
import type { Story } from '@/lib/what-changed';

const MONO = { fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' } as const;
const TONE = { hot: 'var(--heat)', cold: 'var(--cold)' } as const;

// "What changed" (design variant A2, docs/design/homepage-stories/): one fact per
// player against his own normal — a callout tag, one sentence, the number that
// changed in orange (blue for a slump). Stacked on a phone, side by side on desktop.
export function WhatChanged({ stories }: { stories: Story[] }) {
  if (!stories.length) return null;
  return (
    <section data-section="changed">
      <SectionHeading
        kicker="WHAT CHANGED · LAST 5 GAMES VS HIS OWN NORMAL"
        title="What changed."
        sub="Players whose game moved this week."
      />
      <div className="grid gap-2 lg:grid-cols-3 lg:gap-3">
        {stories.map(s => (
          <Link
            key={`${s.playerId}-${s.kind}`}
            href={playerUrl(s.playerId, s.first, s.last)}
            className="flex items-start gap-3 rounded-xl border border-l-[3px] p-3 transition-colors hover:bg-[var(--bg-hover)] lg:gap-3.5 lg:px-[18px] lg:py-4"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border)', borderLeftColor: TONE[s.tone] }}
          >
            <Headshot src={s.photo} name={`${s.first} ${s.last}`} team={s.team} size={44} />
            <span className="flex min-w-0 flex-col items-start">
              <span
                className="rounded-md px-2 py-[3px] text-[11px] font-extrabold uppercase tracking-[0.08em]"
                style={{ ...MONO, color: TONE[s.tone], background: `color-mix(in srgb, ${TONE[s.tone]} 14%, transparent)` }}
              >
                {s.tag}
              </span>
              <span className="mt-2 text-base font-medium leading-snug lg:text-lg" style={{ color: 'var(--text-bright)' }}>
                {s.pre}<span className="font-bold" style={{ color: TONE[s.tone] }}>{s.hi}</span>{s.post}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
