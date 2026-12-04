#!/usr/bin/env node
// Save or publish a feature article (lib/articles.ts) on the live site.
//   node scripts/article.mjs draft path/to/article.md   → prints the preview link
//   node scripts/article.mjs publish <slug>             → publishes it
// Reads INGEST_API_KEY from .env.local. No deploy, no database load.
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
  .split('\n').filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^["']|["']$/g, '')]));
const SITE = process.env.SITE ?? 'https://hockeymomentum.com';
const [action, arg] = process.argv.slice(2);
if (!['draft', 'publish'].includes(action) || !arg) {
  console.error('usage: node scripts/article.mjs draft <file.md> | publish <slug>');
  process.exit(2);
}
const body = action === 'draft' ? { action, markdown: readFileSync(arg, 'utf8') } : { action, slug: arg };
const res = await fetch(`${SITE}/api/articles`, {
  method: 'POST',
  headers: { 'x-api-key': env.INGEST_API_KEY, 'content-type': 'application/json' },
  body: JSON.stringify(body),
});
const out = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
console.log(JSON.stringify(out, null, 2));
if (res.ok && action === 'publish') {
  // Blobs reads are eventually consistent (~60 s): render the pages once more.
  console.log('waiting 70 s for the write to reach every edge, then re-rendering…');
  await new Promise(r => setTimeout(r, 70_000));
  const again = await fetch(`${SITE}/api/articles`, { method: 'POST', headers: { 'x-api-key': env.INGEST_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'refresh', slug: arg }) });
  console.log(JSON.stringify(await again.json().catch(() => ({ error: `HTTP ${again.status}` }))));
}
process.exit(res.ok ? 0 : 1);
