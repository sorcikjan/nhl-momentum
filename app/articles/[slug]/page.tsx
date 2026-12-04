import type { Metadata } from 'next';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { getArticle } from '@/lib/articles';
import { SITE_URL } from '@/lib/site';
import { ArticleView, heroPath } from '@/components/articles/ArticleView';

// Re-rendered on publish (/api/articles); no database reads.
export const revalidate = 86400;
export function generateStaticParams() { return []; }

const published = cache(async (slug: string) => {
  const a = await getArticle(slug);
  return a?.status === 'published' ? a : null;
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = await published((await params).slug);
  if (!a) return { title: 'Article' };
  const url = `${SITE_URL}/articles/${a.slug}`;
  const image = { url: `${SITE_URL}${heroPath(a.slug, a.modifiedAt)}`, width: 1600, height: 900, alt: a.image_alt };
  return {
    title: { absolute: `${a.seo_title} — momentum.` },
    description: a.meta_description,
    alternates: { canonical: url, types: { 'application/rss+xml': `${SITE_URL}/articles/feed.xml` } },
    authors: [{ name: 'Jan Šorčík', url: `${SITE_URL}/authors/jan-sorcik` }],
    openGraph: {
      type: 'article', url, title: a.og_title, description: a.meta_description, siteName: 'momentum.',
      publishedTime: a.publishedAt ?? undefined, modifiedTime: a.modifiedAt, authors: [`${SITE_URL}/authors/jan-sorcik`],
      images: [image], locale: a.language === 'en' ? 'en_US' : a.language,
    },
    twitter: { card: 'summary_large_image', title: a.og_title, description: a.meta_description, images: [image.url] },
  };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const a = await published((await params).slug);
  if (!a) notFound();
  return <ArticleView a={a} />;
}
