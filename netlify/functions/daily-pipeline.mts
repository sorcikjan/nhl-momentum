import type { Config } from '@netlify/functions';
import { dailyScope } from '../../lib/sweep-policy';

// Scheduled trigger — fires at 08:00 UTC daily. The day's one full run: the only
// scheduled job that recalculates every player's metrics (see postgame-sync.mts).
// Just POSTs to the background worker which has a 15-minute timeout.
// This function completes in <1 second, well within Netlify's 26s sync limit.
// Pages: every page on Mondays, otherwise only what changed (lib/sweep-policy.ts).

export default async function handler() {
  const base = process.env.INTERNAL_URL ?? 'https://nhl-momentum.netlify.app';
  const ingestKey = process.env.INGEST_API_KEY ?? '';

  const res = await fetch(`${base}/.netlify/functions/daily-worker-background`, {
    method: 'POST',
    headers: { 'x-api-key': ingestKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ phases: ['rosters', 'backfill', 'gamelogs', 'outcomes', 'outcomes-backfill', 'metrics', 'what-changed', 'snapshots', 'odds', 'energy', 'extras', 'recap', 'game-stories', 'signals', 'defense', 'prune'], revalidate: dailyScope() }),
  });

  console.log('[daily-pipeline] triggered background worker, status:', res.status);
}

export const config: Config = {
  schedule: '0 8 * * *',
};
