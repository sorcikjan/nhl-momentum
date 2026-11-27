import type { Metadata } from 'next';
import { cache } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import { ProfileTabs } from '@/components/player/v3/ProfileTabs';
import { TeamHero, TeamMini } from '@/components/team/TeamHeader';
import { TeamNowTab, TeamPlayersTab, TeamScheduleTab } from '@/components/team/TeamTabs';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildTeamView } from '@/lib/team-view';
import { SHARE_IMAGE, breadcrumbLd, faqLd, teamLd } from '@/lib/seo';
import { SITE_URL } from '@/lib/site';
import { slugify, teamUrl } from '@/lib/urls';

// Team page v2 (docs/superpowers/specs/2026-11-27-team-page-v2-design.md):
// built from the NHL API and the saved rankings, no database reads. Team
// pages are revalidated after each of the team's games (/api/revalidate).
export const revalidate = 604800; // backstop: pages change on /api/revalidate (lib/cache-policy.ts)

// Render on first visit, then serve from the ISR cache. Empty on purpose:
// prerendered dynamic routes 404 on Netlify (27 Nov 2026).
export function generateStaticParams() {
  return [];
}

// One build per render, shared by generateMetadata and the page. A team that
// isn't in the NHL resolves to null; an API failure throws, so ISR keeps the
// last good page.
const cachedView = cache((id: string) => (/^\d+$/.test(id) ? buildTeamView(Number(id)) : Promise.resolve(null)));

const TABS = ['now', 'schedule', 'players'] as const;
const LABELS = { now: 'Now', schedule: 'Schedule', players: 'Players' };

export async function generateMetadata({ params }: { params: Promise<{ id: string; slug: string }> }): Promise<Metadata> {
  const { id } = await params;
  const v = await cachedView(id);
  if (!v) return { title: 'Team' };
  // The query people type comes first: "edmonton oilers standings" (GSC, Nov 2026).
  const title = `${v.name} Standings, Stats & Schedule ${v.season}`;
  const desc = `${v.updated} — ${v.verdict} ${v.common} record ${v.tiles[2].value}, player stats, form, power ranking and next games.`;
  return {
    title,
    description: desc,
    alternates: { canonical: `${SITE_URL}${teamUrl(v.id, v.name)}` },
    openGraph: { title: `${v.name} — momentum.`, description: desc, images: [SHARE_IMAGE] },
    twitter: { images: [SHARE_IMAGE.url], card: 'summary_large_image', title, description: desc },
  };
}

export default async function TeamPage({ params }: { params: Promise<{ id: string; slug: string }> }) {
  const { id, slug } = await params;
  const v = await cachedView(id);
  if (!v) notFound();
  if (slug !== slugify(v.name)) permanentRedirect(teamUrl(v.id, v.name));
  const url = `${SITE_URL}${teamUrl(v.id, v.name)}`;

  return (
    <>
      <JsonLd data={teamLd({
        name: v.name, url, division: v.division,
        logo: `https://assets.nhle.com/logos/nhl/svg/${v.abbrev}_dark.svg`,
        athletes: v.skaters.concat().slice(0, 40).map(p => ({ name: p.name, url: `${SITE_URL}${p.href}` })),
      })} />
      <JsonLd data={breadcrumbLd([
        { name: 'NHL standings', url: `${SITE_URL}/standings` },
        { name: `${v.division} Division`, url: `${SITE_URL}/standings` },
        { name: v.name, url },
      ])} />
      {v.faq.length > 0 && <JsonLd data={faqLd(v.faq)} />}
      <ProfileTabs
        initial="now"
        tabs={TABS}
        labels={LABELS}
        label={`${v.name} team page`}
        hero={<TeamHero v={v} />}
        mini={<TeamMini v={v} />}
        panels={{ now: <TeamNowTab v={v} />, schedule: <TeamScheduleTab v={v} />, players: <TeamPlayersTab v={v} /> }}
      />
    </>
  );
}
