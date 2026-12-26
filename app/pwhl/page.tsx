import type { Metadata } from 'next';
import { cache } from 'react';
import { SectionHeading, SectionLink } from '@/components/ds';
import { FormList, Note, Standings, type FormLabels } from '@/components/pwhl/PwhlParts';
import { JsonLd } from '@/components/seo/JsonLd';
import { fetchPwhl, MIN_GAMES, PWHL_SOURCE } from '@/lib/pwhl';
import { SHARE_IMAGE } from '@/lib/seo';
import { SITE_URL } from '@/lib/site';

// Who's hot in the PWHL (pilot, approved 2026-12-26): the league's feed only,
// no database. An hour of cache per feed answer and per page.
export const revalidate = 3600;

const URL = `${SITE_URL}/pwhl`;
const data = cache(() => fetchPwhl());
const day = (d = new Date()) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' });
const dec = (n: number) => n.toFixed(1);

const LABELS: FormLabels = {
  games: r => `${r.g}+${r.a} in ${r.gp} ${r.gp === 1 ? 'game' : 'games'}`,
  minutes: r => (r.minPerPoint ? `${dec(r.minPerPoint)} minutes for a point` : null),
  head: { player: 'Player', games: 'Last 5 games', minutes: 'Minutes for a point' },
  short: gp => `${gp} games`, num: dec,
  pos: isD => (isD ? 'defense' : 'forward'), empty: 'Not enough games yet.',
};

async function view() {
  const d = await data();
  const hot = d.form.filter(r => r.gp >= MIN_GAMES && r.minPerPoint != null).slice(0, 10);
  const teams = new Map(d.standings.map(s => [s.team, s.name]));
  const top = hot[0];
  const summary = top
    ? `${top.name} (${teams.get(top.team) ?? top.team}) has ${top.pts} points in her last ${top.gp} games, a point every ${dec(top.minPerPoint!)} minutes on ice${d.leagueMpp ? ` (league average ${dec(d.leagueMpp)})` : ''}.`
    : 'The PWHL players in the best form over their last five games.';
  return { d, hot, teams, summary };
}

export async function generateMetadata(): Promise<Metadata> {
  const v = await view().catch(() => null);
  const title = `Who's Hot in the PWHL: Last 5 Games, ${day()}`;
  const description = `${v?.summary ?? ''} PWHL form rankings by points per minute on ice, plus standings.`.trim().slice(0, 160);
  return {
    title: { absolute: `${title} | momentum.` },
    description,
    alternates: { canonical: URL },
    openGraph: { url: URL, title, description, images: [SHARE_IMAGE] },
    twitter: { card: 'summary_large_image', title, description, images: [SHARE_IMAGE.url] },
  };
}

export default async function PwhlPage() {
  const { d, hot, teams, summary } = await view();
  return (
    <div className="flex flex-col gap-12 pb-20 lg:pb-0">
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'CollectionPage', name: "Who's hot in the PWHL", url: URL, description: summary,
        mainEntity: { '@type': 'ItemList', itemListElement: hot.map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: r.name })) },
      }} />
      <SectionHeading as="h1" size="page" kicker={`PWHL · LAST 5 GAMES · ${day().toUpperCase()}`} title="Who's hot in the PWHL." sub={summary} />

      <section data-section="pwhl-hot">
        <SectionHeading kicker="FORM" title="Hottest skaters"
          sub={`Goals + assists over the last five games and how many minutes on ice each point takes (at least ${MIN_GAMES} games). Fewer is hotter${d.leagueMpp ? `; the league average is ${dec(d.leagueMpp)} minutes` : ''}.`} />
        <FormList rows={hot} teams={teams} l={LABELS} />
      </section>

      {d.standings.length > 0 && (
        <section data-section="pwhl-standings">
          <SectionHeading kicker="STANDINGS" title="PWHL standings"
            sub="Top four in each conference make the playoffs. A regulation win is worth 3 points, an overtime or shootout win 2, an overtime or shootout loss 1." />
          <Standings rows={d.standings} l={{ gp: 'GP', wl: 'W-L', pts: 'PTS' }} />
        </section>
      )}

      <div className="flex flex-col gap-1">
        {d.partial && <Note>Some league data didn&apos;t load; we&apos;ll try again within the hour.</Note>}
        <Note>Data: {PWHL_SOURCE}{d.asOf ? `, games through ${new Date(`${d.asOf}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}` : ''}. Same rules as our NHL rankings: last five games, points per minute on ice.</Note>
      </div>

      <div className="flex flex-wrap gap-5 border-t pt-5" style={{ borderColor: 'var(--border-soft)' }}>
        <SectionLink href="/cesky-v-pwhl">Czech players in the PWHL (in Czech)</SectionLink>
        <SectionLink href="/hot">Who&apos;s hot in the NHL</SectionLink>
      </div>
    </div>
  );
}
