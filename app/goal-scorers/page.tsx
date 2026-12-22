import type { Metadata } from 'next';
import { cache } from 'react';
import { ScorersBody, scorersFaq } from '@/components/scorers/ScorersBody';
import { JsonLd } from '@/components/seo/JsonLd';
import { RECORD } from '@/lib/scorers';
import { fetchScorers } from '@/lib/scorers-data';
import { readRecord, summarize } from '@/lib/scorers-record';
import { breadcrumbLd, itemListLd, SHARE_IMAGE } from '@/lib/seo';
import { SITE_URL } from '@/lib/site';
import { slugify } from '@/lib/urls';

// NHL API, plus one small ops_state row for the track record (lib/scorers-record.ts;
// the backtest stands in when it can't be read). Hourly, so the page
// moves to the next day's games soon after midnight in New York.
export const revalidate = 3600;

const URL = `${SITE_URL}/goal-scorers`;
const tonight = cache(() => fetchScorers());

export async function generateMetadata(): Promise<Metadata> {
  const v = await tonight();
  const day = new Date(`${v.date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const names = v.top.map(p => `${p.name} ${Math.round(p.chance * 100)}%`).join(', ');
  const description = (names
    ? `Who will score tonight in the NHL (${day}): ${names}. Every game's likeliest goal scorer, with our public track record.`
    : 'Who will score tonight in the NHL: every game\'s likeliest goal scorer, with our public track record.').slice(0, 160);
  return {
    title: { absolute: `Who Will Score Tonight? NHL Goal Scorer Chances, ${day} | momentum.` },
    description,
    alternates: { canonical: URL },
    openGraph: { url: URL, title: `Who scores tonight in the NHL, ${day}`, description },
    twitter: { card: 'summary_large_image', title: `Who scores tonight in the NHL, ${day}`, images: [SHARE_IMAGE.url] },
  };
}

export default async function GoalScorersPage() {
  const [v, live] = await Promise.all([tonight(), readRecord()]);
  const record = summarize(live, RECORD);
  return (
    <>
      {v.top.length > 0 && <JsonLd data={itemListLd(v.games.map(g => g.picks[0]).sort((a, b) => b.chance - a.chance).map(p => ({ name: p.name, url: `${SITE_URL}/players/${p.id}/${slugify(p.name)}` })))} />}
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: scorersFaq(record).map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }} />
      <JsonLd data={breadcrumbLd([{ name: 'Who scores tonight', url: URL }])} />
      <ScorersBody v={v} record={record} />
    </>
  );
}
