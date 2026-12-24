import type { Metadata } from 'next';
import { cache } from 'react';
import { PACE_FAQ, PaceBody } from '@/components/pace/PaceBody';
import { JsonLd } from '@/components/seo/JsonLd';
import { paceAnswer } from '@/lib/points-pace';
import { fetchPace } from '@/lib/points-pace-data';
import { breadcrumbLd, itemListLd, SHARE_IMAGE } from '@/lib/seo';
import { SITE_URL } from '@/lib/site';
import { slugify } from '@/lib/urls';

// NHL stats API plus the saved rankings (last five games). Totals change once
// a night; six hours keeps it fresh without extra load.
export const revalidate = 21600;

const URL = `${SITE_URL}/points-pace`;
const pace = cache(() => fetchPace());
const dayOf = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export async function generateMetadata(): Promise<Metadata> {
  const v = await pace();
  const day = dayOf(v.date);
  const description = `${paceAnswer(v)} Every NHL player's points pace over 82 games, and whether his last five games are keeping it up.`.slice(0, 160);
  return {
    title: { absolute: `Who's on Pace for 100 Points? NHL Points Pace Tracker, ${day} | momentum.` },
    description,
    alternates: { canonical: URL },
    openGraph: { url: URL, title: `Who's on pace for 100 points in the NHL, ${day}`, description },
    twitter: { card: 'summary_large_image', title: `Who's on pace for 100 points in the NHL, ${day}`, images: [SHARE_IMAGE.url] },
  };
}

export default async function PointsPacePage() {
  const v = await pace();
  return (
    <>
      {v.rows.length > 0 && <JsonLd data={itemListLd(v.rows.slice(0, 20).map(r => ({ name: r.name, url: `${SITE_URL}/players/${r.id}/${slugify(r.name)}` })))} />}
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: PACE_FAQ.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }} />
      <JsonLd data={breadcrumbLd([{ name: 'Points pace', url: URL }])} />
      <PaceBody v={v} day={dayOf(v.date)} date={v.date} />
    </>
  );
}
