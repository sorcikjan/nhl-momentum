import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { WeekHotBody } from '@/components/hot/WeekHotBody';
import { JsonLd } from '@/components/seo/JsonLd';
import { AUTHOR } from '@/lib/articles';
import { allWeeks, fetchWeek, isPublishedWeek, weekEnd, weekLabel } from '@/lib/hot-week';
import { breadcrumbLd, itemListLd } from '@/lib/seo';
import { SITE_URL } from '@/lib/site';

// A finished week never changes: built on the first visit, then served from
// the cache. NHL stats API only, no database reads (lib/hot-week.ts).
export const revalidate = 604800;

// Empty on purpose: prerendered dynamic routes 404 on Netlify (27 Nov 2026).
export function generateStaticParams() {
  return [];
}

// An API failure throws, so ISR keeps the last good page.
const cachedWeek = cache((week: string) => fetchWeek(week));

type Props = { params: Promise<{ week: string }> };

const imagePath = (week: string) => `/hot/week/${week}/image`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { week } = await params;
  if (!isPublishedWeek(week)) return {};
  const v = await cachedWeek(week);
  const label = weekLabel(week);
  const year = week.slice(0, 4);
  const url = `${SITE_URL}/hot/week/${week}`;
  const title = `Hottest NHL Players This Week (${label}, ${year}) — Hot & Cold | momentum.`;
  const top = v.hot.slice(0, 3).map(h => `${h.name} ${h.points}`).join(', ');
  const description = `Who heated up and who went cold in the NHL, ${label}: ${top} points. Plus the coldest scorers, the best and worst goalie and team of the week.`.slice(0, 160);
  const image = { url: imagePath(week), width: 1600, height: 900, alt: `Hot and cold in the NHL, week of ${label}` };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type: 'article', url, title: `Who heated up and who went cold in the NHL, ${label}`, description, images: [image], publishedTime: `${weekEnd(week)}T10:00:00Z` },
    twitter: { card: 'summary_large_image', title: `Hot & cold in the NHL, ${label}`, description, images: [image.url] },
  };
}

export default async function WeekPage({ params }: Props) {
  const { week } = await params;
  if (!isPublishedWeek(week)) notFound();
  const v = await cachedWeek(week);
  if (!v.hot.length) notFound();
  const url = `${SITE_URL}/hot/week/${week}`;
  const published = new Date(Date.parse(`${week}T10:00:00Z`) + 7 * 86_400_000).toISOString();
  return (
    <>
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'NewsArticle',
        headline: `Who heated up and who went cold in the NHL, ${v.label}`,
        description: v.lede,
        image: [`${SITE_URL}${imagePath(week)}`],
        datePublished: published,
        dateModified: published,
        author: [{ '@type': 'Person', name: AUTHOR.name, url: `${SITE_URL}${AUTHOR.path}` }],
        publisher: { '@type': 'Organization', name: 'momentum.', url: SITE_URL, logo: { '@type': 'ImageObject', url: `${SITE_URL}/apple-icon.png` } },
        mainEntityOfPage: url,
        isAccessibleForFree: true,
      }} />
      <JsonLd data={itemListLd(v.hot.map(h => ({ name: h.name, url: `${SITE_URL}${h.href}` })))} />
      <JsonLd data={breadcrumbLd([
        { name: 'Heat index', url: `${SITE_URL}/hot` },
        { name: `Hot & cold, ${v.label}`, url },
      ])} />
      <WeekHotBody v={v} weeks={allWeeks()} />
    </>
  );
}
