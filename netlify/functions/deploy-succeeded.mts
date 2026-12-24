import type { Handler } from '@netlify/functions';

// Netlify event function: runs after every successful deploy. A deploy empties
// the page cache, so start pre-rendering the sitemap (prewarm-background) once
// the new version serves. Production only: branch deploys have their own cache.
const handler: Handler = async (event) => {
  let context = '';
  try { context = JSON.parse(event.body ?? '{}')?.payload?.context ?? ''; } catch { /* ignore */ }
  if (context && context !== 'production') return { statusCode: 200, body: 'skipped' };
  const base = process.env.INTERNAL_URL ?? 'https://nhl-momentum.netlify.app';
  try {
    await fetch(`${base}/.netlify/functions/prewarm-background`, {
      method: 'POST',
      headers: { 'x-api-key': process.env.INGEST_API_KEY ?? '', 'Content-Type': 'application/json' },
      body: JSON.stringify({ delayMs: 60_000 }),
      signal: AbortSignal.timeout(8_000),
    });
  } catch (e) { console.error('[deploy-succeeded] prewarm trigger failed', e); }
  return { statusCode: 200, body: 'ok' };
};

export { handler };
