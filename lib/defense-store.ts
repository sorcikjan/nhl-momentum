import { getStore } from '@netlify/blobs';
import type { DefenseState, DefenseView } from './defense';

// Where the defensive ranking lives (lib/defense.ts): the pipeline's running
// state and the finished view, in Blobs. Pages never query the database for it.
export const DEFENSE_STORE = 'ops';
export const stateKey = (season: string) => `defense/state-${season}`;
export const VIEW_KEY = 'defense/view';
export type DefenseSaved = { savedAt: string; view: DefenseView };

const strong = () => getStore({ name: DEFENSE_STORE, consistency: 'strong' });

export async function loadState(season: string): Promise<DefenseState | null> {
  return (await strong().get(stateKey(season), { type: 'json' })) as DefenseState | null;
}
export async function saveState(st: DefenseState): Promise<void> {
  await strong().setJSON(stateKey(st.season), st);
}
export async function saveView(view: DefenseView): Promise<void> {
  await strong().setJSON(VIEW_KEY, { savedAt: new Date().toISOString(), view } satisfies DefenseSaved);
}

// For the page: null = nothing saved yet (before the first pipeline run);
// 'unreachable' = the store failed or was slow (or local dev without Blobs).
export async function readDefense(timeoutMs = 4_000): Promise<DefenseSaved | null | 'unreachable'> {
  // Local dev has no Blobs: DEFENSE_DEV_FILE=<path to a DefenseSaved JSON> shows real data.
  if (process.env.NODE_ENV !== 'production' && process.env.DEFENSE_DEV_FILE) {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(process.env.DEFENSE_DEV_FILE, 'utf8')) as DefenseSaved;
  }
  try {
    return await Promise.race([
      (strong().get(VIEW_KEY, { type: 'json' }) as Promise<DefenseSaved | null>).then(v => v ?? null),
      new Promise<'unreachable'>(resolve => setTimeout(() => resolve('unreachable'), timeoutMs)),
    ]);
  } catch {
    return 'unreachable';
  }
}
