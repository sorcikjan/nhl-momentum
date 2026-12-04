import type { Metadata } from 'next';
import Link from 'next/link';
import { listArticles } from '@/lib/articles';
import { SITE_URL } from '@/lib/site';
import { SHARE_IMAGE } from '@/lib/seo';
import { SectionHeading } from '@/components/ds';
import { heroPath } from '@/components/articles/ArticleView';

export const revalidate = 86400; // re-rendered on publish (/api/articles)

export const metadata: Metadata = {
  title: 'NHL Analysis — Who\'s Hot, Who\'s Not, and Why',
  description: 'Data-driven NHL analysis from momentum.: breakouts, slumps, goalie form and the numbers behind them, checked against the NHL\'s official stats.',
  alternates: { canonical: `${SITE_URL}/articles`, types: { 'application/rss+xml': `${SITE_URL}/articles/feed.xml` } },
  openGraph: { images: [SHARE_IMAGE] },
};

const MONO = { fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' } as const;

export default async function ArticlesPage() {
  const articles = await listArticles();
  return (
    <div className="flex max-w-[760px] flex-col gap-8 pb-20 lg:pb-0">
      <SectionHeading as="h1" size="page" kicker="ANALYSIS" title="The numbers behind the story."
        sub="Breakouts, slumps and goalie form, told with Heat and the NHL's official stats." />
      {articles.length === 0 && <p style={{ color: 'var(--text-dim)' }}>The first article is on its way.</p>}
      <div className="flex flex-col gap-6">
        {articles.map(a => (
          <Link key={a.slug} href={`/articles/${a.slug}`} className="group flex flex-col gap-3 sm:flex-row sm:gap-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={heroPath(a.slug, a.modifiedAt)} alt="" width={320} height={180} loading="lazy" className="h-auto w-full rounded-lg sm:w-[240px]" />
            <div className="flex flex-col gap-1.5">
              <div className="text-[11px] uppercase tracking-[0.1em]" style={{ color: 'var(--text-dim)', ...MONO }}>
                {new Date(a.publishedAt!).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })}
              </div>
              <h2 className="text-[19px] font-bold leading-[1.25] group-hover:underline" style={{ color: 'var(--text-bright)' }}>{a.headline}</h2>
              <p className="text-[14px] leading-[1.5]" style={{ color: 'var(--text-dim)' }}>{a.meta_description}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
