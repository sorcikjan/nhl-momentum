import type { BackgroundHandler } from '@netlify/functions';
import { waitForDb } from '../lib/pipeline';
import { sitemapUrls, warmOrder, shouldStop } from '../lib/prewarm';

// Background function (15 min): fetch every sitemap page once so the page
// cache is full before Googlebot comes (netlify/lib/prewarm.ts).
// Triggered by deploy-succeeded and at the end of the daily worker.
// POST /.netlify/functions/prewarm-background, header x-api-key.

const SITE = process.env.PUBLIC_SITE_URL ?? 'https://hockeymomentum.com';
const BUDGET_MS = 13 * 60_000;
const PAUSE_MS = 800;       // between pages, per lane
const LANES = 2;            // at most two renders at a time
const PAGE_TIMEOUT_MS = 25_000;
const DB_CHECK_EVERY = 40;

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

const handler: BackgroundHandler = async (event) => {
  const key = event.headers['x-api-key'] ?? event.headers['X-Api-Key'] ?? '';
  if (!process.env.INGEST_API_KEY || key !== process.env.INGEST_API_KEY) {
    console.error('[prewarm] unauthorized');
    return;
  }
  const body = event.body ? JSON.parse(event.body) : {};
  const started = Date.now();
  if (body.delayMs) await sleep(Math.min(Number(body.delayMs) || 0, 120_000));

  if (!(await waitForDb({ maxWaitMs: 120_000 }))) {
    console.error('[prewarm] database slow, skipped');
    return;
  }

  let urls: string[];
  try {
    const res = await fetch(`${SITE}/sitemap.xml`, { signal: AbortSignal.timeout(30_000) });
    urls = warmOrder(sitemapUrls(await res.text()));
  } catch (e) {
    console.error('[prewarm] sitemap failed', e);
    return;
  }

  const results: { url: string; status: number; ms: number }[] = [];
  let next = 0;
  let stopped = '';
  const lane = async () => {
    while (!stopped && next < urls.length) {
      if (Date.now() - started > BUDGET_MS) { stopped = 'time budget'; break; }
      const i = next++;
      if (i > 0 && i % DB_CHECK_EVERY === 0 && !(await waitForDb({ maxWaitMs: 60_000 }))) { stopped = 'database slow'; break; }
      const t = Date.now();
      let status = 0;
      try {
        const res = await fetch(urls[i], {
          headers: { 'User-Agent': 'momentum-prewarm/1.0' },
          signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
        });
        await res.arrayBuffer();
        status = res.status;
      } catch { status = 0; }
      results.push({ url: urls[i], status, ms: Date.now() - t });
      if (shouldStop(results)) { stopped = '5 failures in a row'; break; }
      await sleep(PAUSE_MS);
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));

  const slow = results.filter(r => r.ms > 2_000).length;
  const bad = results.filter(r => r.status !== 200).length;
  console.log(`[prewarm] ${results.length}/${urls.length} pages, ${slow} over 2 s, ${bad} not 200${stopped ? `, stopped: ${stopped}` : ''}, ${Math.round((Date.now() - started) / 1000)} s`);
};

export { handler };
