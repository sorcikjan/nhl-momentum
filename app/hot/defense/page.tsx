import type { Metadata } from 'next';
import { DEFENSE_FAQ, DefenseHotBody } from '@/components/hot/DefenseHotBody';
import { JsonLd } from '@/components/seo/JsonLd';
import { readDefense } from '@/lib/defense-store';
import { fetchRankings } from '@/lib/data';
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
  // One ops_state row written by the pipeline (lib/defense-store.ts).
  // Heat places too: the orange ring next to the blue one on each photo.
  const [read, rankings] = await Promise.all([readDefense(), fetchRankings().catch(() => null)]);
  // A failed or slow store read shows the "being built" note instead of a 500
  // (9 Dec 2026: the page threw on every render and was never cached). The
  // ingest revalidates this page after every save, so the note doesn't stay.
  const saved = read === 'unreachable' ? null : read;
  const updated = (saved ? new Date(saved.savedAt) : new Date()).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' }).toUpperCase();
  const list = (saved?.view.rows ?? []).slice(0, 50).map(r => ({ name: r.name, url: `${SITE_URL}${r.href}` }));
  return (
    <>
      {list.length > 0 && <JsonLd data={itemListLd(list)} />}
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: DEFENSE_FAQ.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }} />
      <DefenseHotBody view={saved?.view ?? null} updated={updated} attackRanks={rankings?.heatRankByPlayer} />
    </>
  );
}
