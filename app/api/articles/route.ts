import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { AUTHOR, articleProblems, parseArticle, publish, saveDraft, toFront } from '@/lib/articles';
import { SITE_URL } from '@/lib/site';

// POST { action: 'draft', markdown } → saves the draft, returns its preview link.
// POST { action: 'publish', slug }   → publishes it and re-renders just the
// article pages. No /api/revalidate: that marks every saved database answer
// stale and sends the whole site back to the database (2026-12-03, 16:00).
export const maxDuration = 30;

export async function POST(request: Request) {
  if ((request.headers.get('x-api-key') ?? '') !== process.env.INGEST_API_KEY) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const body = await request.json().catch(() => null) as { action?: string; markdown?: string; slug?: string } | null;

  try {
    if (body?.action === 'draft' && typeof body.markdown === 'string') {
      const { front, body: text } = parseArticle(body.markdown);
      const f = toFront(front, text);
      const problems = articleProblems(f, text);
      if (problems.length) return NextResponse.json({ error: 'not saved', problems }, { status: 422 });
      const a = await saveDraft(f, text);
      if (a.status === 'published') revalidateArticle(a.slug);
      return NextResponse.json({
        saved: a.slug, status: a.status,
        preview: `${SITE_URL}/drafts/${a.slug}?t=${a.token}`,
        blocksPublishing: articleProblems(f, text, true),
      });
    }
    // Blobs reads are eventually consistent: render the pages again once the
    // write has reached every edge (scripts/article.mjs calls this a minute later).
    if (body?.action === 'refresh' && typeof body.slug === 'string') {
      revalidateArticle(body.slug);
      return NextResponse.json({ refreshed: body.slug });
    }
    if (body?.action === 'publish' && typeof body.slug === 'string') {
      const a = await publish(body.slug);
      revalidateArticle(a.slug);
      return NextResponse.json({ published: a.slug, url: `${SITE_URL}/articles/${a.slug}`, publishedAt: a.publishedAt });
    }
  } catch (e) {
    return NextResponse.json({ error: String(e instanceof Error ? e.message : e) }, { status: 422 });
  }
  return NextResponse.json({ error: 'expected { action: "draft", markdown } or { action: "publish", slug }' }, { status: 400 });
}

function revalidateArticle(slug: string) {
  for (const p of [`/articles/${slug}`, `/articles/${slug}/image`, '/articles', '/articles/feed.xml', AUTHOR.path, '/sitemap.xml']) revalidatePath(p);
}
