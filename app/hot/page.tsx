import type { Metadata } from 'next';
import { cache } from 'react';
import { HEAT_FAQ, HotBody } from '@/components/hot/HotBody';
import { JsonLd } from '@/components/seo/JsonLd';
import { SHARE_IMAGE, itemListLd } from '@/lib/seo';
import { SITE_URL } from '@/lib/site';
import { fetchRankings } from '@/lib/data';
import { minText } from '@/lib/heat';
import { hotView } from '@/lib/hot-view';
import { fetchDefenseRanks } from '@/lib/rank-maps';
import { assertDatabaseUp } from '@/lib/supabase';

// Free-tier database: data changes only when the pipeline runs, and pipeline
// runs call /api/revalidate — so a longer interval costs no freshness.
export const revalidate = 86400; // backstop: pages change on /api/revalidate (lib/cache-policy.ts)

// One read of the saved rankings per render, shared by metadata and page.
const rankingsOnce = cache(() => fetchRankings().catch(() => null));

// The homepage owns "who's hot in the NHL right now"; this page answers
// "hottest NHL players", the full ranking.
const TITLE = 'Hottest NHL Players Right Now — Every Skater Ranked, Last 5 Games | momentum.';
const DESCRIPTION = "Who's hot in the NHL right now: every skater ranked by how often he scores, a point every so many minutes on ice over his last five games, who's heating up, who's going cold, and the hottest player on every team.";

// The answer first (agentic-web research 2026-12-22: assistants cite pages
// whose title and first sentence answer the question): today's leader in the snippet.
export async function generateMetadata(): Promise<Metadata> {
  const top = (await rankingsOnce())?.momentumLeaders?.skaters?.[0];
  const name = top ? `${top.players?.first_name ?? ''} ${top.players?.last_name ?? ''}`.trim() : '';
  const description = name
    ? `${name} is the hottest player in the NHL right now: a point every ${minText(top.momentum_ppm)} on ice over his last five games. Every skater ranked, who's heating up and who's going cold.`.slice(0, 160)
    : DESCRIPTION;
  return {
    title: { absolute: TITLE },
    description,
    alternates: { canonical: `${SITE_URL}/hot` },
    openGraph: { title: 'Hottest NHL players right now — momentum.', description },
    twitter: { card: 'summary_large_image', title: 'Hottest NHL players right now — momentum.', images: [SHARE_IMAGE.url] },
  };
}

// Heat page per docs/design/redesign-2026 DesktopHotPlayers / MobileHotPlayers.
export default async function HotPage() {
  // Throws only if the database is down and nothing was saved to render from.
  await assertDatabaseUp();
  const [rankings, defenseRanks] = await Promise.all([rankingsOnce(), fetchDefenseRanks()]);
  const view = hotView(rankings, defenseRanks);
  const updated = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' }).toUpperCase();
  const list = view.leader ? [{ name: `${view.leader.first} ${view.leader.last}`, url: `${SITE_URL}${view.leader.href}` }, ...[...view.top, ...view.more].map(r => ({ name: r.name, url: `${SITE_URL}${r.href}` }))] : [];
  return (
    <>
      {list.length > 0 && <JsonLd data={itemListLd(list)} />}
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: HEAT_FAQ.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }} />
      <HotBody view={view} updated={updated} />
    </>
  );
}
