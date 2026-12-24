// Pre-rendering pages before crawlers ask for them (2026-12-24).
//
// Every deploy and the daily full revalidate expire the page cache. The next
// visitor then waits for a fresh render: 3–6 s for a player page, 0.6–1 s once
// it is cached (measured 24 Dec 2026 on 8 URLs). The first visitor is often
// Googlebot, which slows down crawling a site that answers slowly. So after
// those moments we fetch the sitemap ourselves, slowly, and Google gets the
// cached copy.

// Page URLs from a sitemap.xml (no XML parser needed for <loc> entries).
export function sitemapUrls(xml: string): string[] {
  const out: string[] = [];
  for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
    const url = m[1].replace(/&amp;/g, '&');
    if (!out.includes(url)) out.push(url);
  }
  return out;
}

// Most valuable first, so a run cut short by its time limit still covered the
// pages Google shows us for: hubs and rankings, nation pages, teams, players,
// then dated pages (games, prediction days, recaps, weeks).
const DATED = /^\/(games|predictions|recaps|hot\/week)\//;
export function warmRank(url: string): number {
  const path = new URL(url).pathname.replace(/\/$/, '');
  if (path === '') return 0;
  if (path.startsWith('/teams/')) return 3;
  if (path.startsWith('/players/')) return 4;
  if (path.startsWith('/articles/')) return 5;
  if (DATED.test(path + '/')) return 6;
  const depth = path.split('/').length - 1;
  if (depth === 1 || path.startsWith('/hot/')) return 1; // hubs, rankings, nation pages
  return 2; // nation topic pages and the rest
}

export function warmOrder(urls: string[]): string[] {
  return urls
    .map((u, i) => ({ u, i, r: warmRank(u) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map(x => x.u);
}

// Stop early when the site itself is in trouble: warming must never pile load
// onto a struggling database.
export function shouldStop(results: { status: number }[], window = 5): boolean {
  const last = results.slice(-window);
  return last.length === window && last.every(r => r.status === 0 || r.status >= 500);
}
