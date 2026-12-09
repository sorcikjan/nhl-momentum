import { getStore } from '@netlify/blobs';
import type { DefenseState, DefenseView } from './defense';

// Where the defensive ranking lives (lib/defense.ts): the pipeline's running
// state and the finished view, in Blobs. Pages never query the database for it.
export const DEFENSE_STORE = 'ops';
export const stateKey = (season: string) => `defense/state-${season}`;
export const VIEW_KEY = 'defense/view';
export type DefenseSaved = { savedAt: string; view: DefenseView };

// Eventual, not strong: strong reads hung on every call in production (8-9 Dec
// 2026) while eventual reads of the same store (the homepage's 'what changed')
// answered in well under a second. The only writer is the pipeline, minutes
// apart; a state read a minute stale only means a few games are added again.
const store = () => getStore({ name: DEFENSE_STORE });

// Blobs can hang for minutes (8 Dec 2026: every call timed out and the ingest
// route never answered). Every call here gives up instead.
function within<T>(op: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    op,
    new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`Blobs ${what} took over ${ms / 1000} s`)), ms); }),
  ]).finally(() => clearTimeout(timer));
}

// Throws when the store can't be read: the caller must not start from an empty
// state and overwrite the season.
export async function loadState(season: string): Promise<DefenseState | null> {
  return (await within(store().get(stateKey(season), { type: 'json' }), 20_000, 'read')) as DefenseState | null;
}
export async function saveState(st: DefenseState): Promise<void> {
  await within(store().setJSON(stateKey(st.season), st), 30_000, 'write');
}
export async function saveView(view: DefenseView): Promise<void> {
  await within(store().setJSON(VIEW_KEY, { savedAt: new Date().toISOString(), view } satisfies DefenseSaved), 30_000, 'write');
}

// For the page: null = nothing saved yet (before the first pipeline run);
// 'unreachable' = the store failed or was slow (or local dev without Blobs).
export async function readDefense(timeoutMs = 8_000): Promise<DefenseSaved | null | 'unreachable'> {
  // Local dev has no Blobs: DEFENSE_DEV_FILE=<path to a DefenseSaved JSON> shows real data.
  if (process.env.NODE_ENV !== 'production' && process.env.DEFENSE_DEV_FILE) {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(process.env.DEFENSE_DEV_FILE, 'utf8')) as DefenseSaved;
  }
  try {
    return await Promise.race([
      (store().get(VIEW_KEY, { type: 'json' }) as Promise<DefenseSaved | null>).then(v => v ?? null),
      new Promise<'unreachable'>(resolve => setTimeout(() => resolve('unreachable'), timeoutMs)),
    ]);
  } catch {
    return 'unreachable';
  }
}
