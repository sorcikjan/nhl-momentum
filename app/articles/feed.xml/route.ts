import { listArticles } from '@/lib/articles';
import { SITE_URL } from '@/lib/site';

export const revalidate = 86400; // re-rendered on publish (/api/articles)

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function GET() {
  const items = (await listArticles()).slice(0, 30).map(a => {
    const url = `${SITE_URL}/articles/${a.slug}`;
    return `<item><title>${esc(a.headline)}</title><link>${url}</link><guid isPermaLink="true">${url}</guid><description>${esc(a.meta_description)}</description><pubDate>${new Date(a.publishedAt!).toUTCString()}</pubDate><dc:creator>Jan Šorčík</dc:creator><enclosure url="${SITE_URL}/articles/${a.slug}/image" type="image/png" length="0"/></item>`;
  }).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>momentum. — NHL analysis</title><link>${SITE_URL}/articles</link><atom:link href="${SITE_URL}/articles/feed.xml" rel="self" type="application/rss+xml"/><description>Data-driven NHL analysis: who's hot, who's not, and why.</description><language>en</language>${items}</channel></rss>`;
  return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } });
}
