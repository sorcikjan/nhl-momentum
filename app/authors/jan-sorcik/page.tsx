import type { Metadata } from 'next';
import Link from 'next/link';
import { AUTHOR, listArticles } from '@/lib/articles';
import { SITE_URL } from '@/lib/site';
import { SHARE_IMAGE } from '@/lib/seo';
import { SectionHeading } from '@/components/ds';
import { JsonLd } from '@/components/seo/JsonLd';

export const revalidate = 86400; // re-rendered on publish (/api/articles)

export const metadata: Metadata = {
  title: `${AUTHOR.name} — Founder and Editor of momentum.`,
  description: `${AUTHOR.name} builds and edits momentum., the independent NHL form tracker behind the Heat score.`,
  alternates: { canonical: `${SITE_URL}${AUTHOR.path}` },
  openGraph: { images: [SHARE_IMAGE], type: 'profile' },
};

export default async function AuthorPage() {
  const articles = await listArticles();
  return (
    <div className="flex max-w-[720px] flex-col gap-8 pb-20 lg:pb-0">
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        mainEntity: { '@type': 'Person', name: AUTHOR.name, url: `${SITE_URL}${AUTHOR.path}`, jobTitle: 'Founder and editor', email: 'mailto:sorcikjan@gmail.com', worksFor: { '@type': 'Organization', name: 'momentum.', url: SITE_URL } },
      }} />
      <SectionHeading as="h1" size="page" kicker="AUTHOR" title={AUTHOR.name} sub="Founder and editor of momentum." />
      <div className="flex flex-col gap-4 text-[15px] leading-[1.7]" style={{ color: 'var(--text)' }}>
        <p>
          Jan built momentum. to answer one question every hockey fan asks before puck drop: who is actually playing well right now? He designed
          the Heat score, the data pipeline that rebuilds it after every NHL game, and the pick model whose full record is public on the{' '}
          <Link href="/accuracy" className="recap-inline-link">accuracy page</Link>.
        </p>
        <p>
          He edits every feature article on the site and fact-checks each number against the NHL&apos;s official stats before it is published.
          How that works is set out in our <Link href="/about#standards" className="recap-inline-link">editorial standards</Link>.
        </p>
        <p>
          Contact: <a href="mailto:sorcikjan@gmail.com" className="recap-inline-link">sorcikjan@gmail.com</a>
        </p>
      </div>
      {articles.length > 0 && (
        <div className="flex flex-col gap-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.1em]" style={{ color: 'var(--text-dim)' }}>Articles</h2>
          <ul className="flex flex-col gap-2">
            {articles.map(a => <li key={a.slug}><Link href={`/articles/${a.slug}`} className="recap-inline-link">{a.headline}</Link></li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
