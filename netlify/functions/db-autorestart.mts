import type { Config } from '@netlify/functions';
import { getStore } from '@netlify/blobs';
import { dbProbeMs, alert } from '../lib/pipeline';
import { decide, initialState, projectRef, TOKEN_CHECK_EVERY_MS, type GuardState } from '../lib/db-autorestart';

// Every 5 minutes: is the database answering? If it hasn't for 10 minutes,
// restart the Supabase project (at most once per 2 h); once it has answered
// well for ~15 minutes after a long outage, catch the pipeline up.
// The free instance hangs on its own (30 Nov 2026: down at 06:31 UTC with only
// a few polls from us) and stayed down 3–6 h; a restart brings it back in ~5 min.
// Needs SUPABASE_ACCESS_TOKEN (personal access token) in Netlify env.

const HEAL_PHASES = ['gamelogs', 'outcomes', 'outcomes-backfill', 'metrics', 'snapshots', 'energy', 'extras', 'recap'];
const KEY = 'db-autorestart/state';

export default async function handler() {
  const store = getStore({ name: 'ops', consistency: 'strong' });
  const prev: GuardState = { ...initialState, ...((await store.get(KEY, { type: 'json' }).catch(() => null)) ?? {}) };

  // Two probes 20 s apart: one slow answer is not an outage.
  let ms = await dbProbeMs(10_000);
  if (ms == null) {
    await new Promise(r => setTimeout(r, 20_000));
    ms = await dbProbeMs(10_000);
  }
  const now = Date.now();
  const { state, action } = decide(prev, ms != null, now);
  state.lastProbeAt = now;
  const ref = projectRef(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const token = process.env.SUPABASE_ACCESS_TOKEN;

  // Once a day, a harmless read proves the token will work when it's needed.
  if (ref && token && (!state.tokenCheckedAt || now - state.tokenCheckedAt >= TOKEN_CHECK_EVERY_MS)) {
    try {
      const res = await fetch(`https://api.supabase.com/v1/projects/${ref}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10_000),
      });
      state.tokenOk = res.ok;
      if (!res.ok) await alert('db autorestart', [`SUPABASE_ACCESS_TOKEN check failed: HTTP ${res.status}`]);
    } catch { /* api.supabase.com unreachable: keep the last verdict */ }
    state.tokenCheckedAt = now;
  } else if (!token) {
    state.tokenOk = false;
  }

  if (action === 'restart') {
    let result: string;
    if (!ref || !token) {
      result = `skipped: ${!ref ? 'no project ref' : 'no SUPABASE_ACCESS_TOKEN'}`;
    } else {
      try {
        const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/restart`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(20_000),
        });
        result = `HTTP ${res.status} ${(await res.text()).slice(0, 200)}`;
      } catch (e) {
        result = `exception ${e}`;
      }
    }
    state.lastRestartResult = `${new Date(now).toISOString()} ${result}`;
    const downMin = Math.round((now - (state.downSince ?? now)) / 60_000);
    console.log(`[db-autorestart] database down ${downMin} min — restart: ${result}`);
    await alert('db autorestart', [`database down ${downMin} min, restart requested: ${result}`]);
  }

  if (action === 'heal') {
    const base = process.env.INTERNAL_URL ?? 'https://nhl-momentum.netlify.app';
    try {
      const res = await fetch(`${base}/.netlify/functions/daily-worker-background`, {
        method: 'POST',
        headers: { 'x-api-key': process.env.INGEST_API_KEY ?? '', 'Content-Type': 'application/json' },
        body: JSON.stringify({ phases: HEAL_PHASES, revalidate: 'summary' }),
        signal: AbortSignal.timeout(20_000),
      });
      console.log(`[db-autorestart] database back — catch-up run triggered: HTTP ${res.status}`);
    } catch (e) {
      console.error('[db-autorestart] catch-up trigger failed:', e);
      state.healPending = true; // try again on the next tick
    }
  }

  if (action === 'none') console.log(`[db-autorestart] ${ms == null ? 'down' : `ok ${ms} ms`}`, JSON.stringify(state));
  await store.setJSON(KEY, state);
}

export const config: Config = { schedule: '*/5 * * * *' };
