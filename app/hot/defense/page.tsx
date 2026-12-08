import type { Metadata } from 'next';
import { DEFENSE_FAQ, DefenseHotBody } from '@/components/hot/DefenseHotBody';
import { JsonLd } from '@/components/seo/JsonLd';
import { readDefense } from '@/lib/defense-store';
import { SHARE_IMAGE, itemListLd } from '@/lib/seo';
import { SITE_URL } from '@/lib/site';

export const revalidate = 86400; // backstop: pages change on /api/revalidate (lib/cache-policy.ts)

export const metadata: Metadata = {
  title: { absolute: 'Best Defensive Players in the NHL Right Now — Shots Against, Last 5 Games | momentum.' },
  description: 'Who is the best defensive player in the NHL right now? Every skater ranked by how much less opponents shoot when he is on the ice at 5-on-5, against his own team, over his last five games.',
  alternates: { canonical: `${SITE_URL}/hot/defense` },
  openGraph: { images: [SHARE_IMAGE], title: 'Best Defensive Players in the NHL Right Now — momentum.', description: 'NHL skaters ranked by shots against with them on the ice, last five games.' },
  twitter: { card: 'summary_large_image', title: 'Best Defensive Players in the NHL Right Now — momentum.', images: [SHARE_IMAGE.url] },
};

export default async function HotDefensePage() {
  // Blobs only (written by the pipeline, lib/defense.ts): no database.
  const read = await readDefense();
  // A failed store read in production throws, so the cache keeps the last good
  // page instead of an empty one for a day. Nothing saved yet (before the first
  // pipeline run) shows the "being built" note; the pipeline's revalidate
  // replaces it.
  if (read === 'unreachable' && process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') {
    throw new Error('hot/defense: Blobs unreachable');
  }
  const saved = read === 'unreachable' ? null : read;
  const updated = (saved ? new Date(saved.savedAt) : new Date()).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' }).toUpperCase();
  const list = (saved?.view.rows ?? []).slice(0, 50).map(r => ({ name: r.name, url: `${SITE_URL}${r.href}` }));
  return (
    <>
      {list.length > 0 && <JsonLd data={itemListLd(list)} />}
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: DEFENSE_FAQ.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }} />
      <DefenseHotBody view={saved?.view ?? null} updated={updated} />
    </>
  );
}
