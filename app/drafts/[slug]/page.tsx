import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getArticle } from '@/lib/articles';
import { ArticleView } from '@/components/articles/ArticleView';

// A draft for its reviewer: the link carries the article's own token. Never
// cached, never indexed.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Draft', robots: { index: false, follow: false, googleBot: { index: false, follow: false } } };

export default async function DraftPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ t?: string }> }) {
  const [{ slug }, { t }] = await Promise.all([params, searchParams]);
  const a = await getArticle(slug);
  if (!a || !t || t !== a.token) notFound();
  return <ArticleView a={a} draft />;
}
