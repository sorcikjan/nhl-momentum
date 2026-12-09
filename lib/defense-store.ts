import { supabaseAdmin } from './supabase';
import type { DefenseState, DefenseView } from './defense';

// Where the defensive ranking lives (lib/defense.ts): the pipeline's running
// state and the finished view, one row each in ops_state (migration 019).
// Moved from Netlify Blobs on 2026-12-09: every Blobs call from the site's
// functions timed out (8-9 Dec), so nothing was ever saved and the page 500'd.
export const stateKey = (season: string) => `defense/state-${season}`;
export const VIEW_KEY = 'defense/view';
export type DefenseSaved = { savedAt: string; view: DefenseView };

async function read<T>(key: string): Promise<T | null> {
  const { data, error } = await supabaseAdmin.from('ops_state').select('value').eq('key', key).maybeSingle();
  if (error) throw new Error(`ops_state read ${key}: ${error.message}`);
  return (data?.value as T | undefined) ?? null;
}
async function write(key: string, value: unknown): Promise<void> {
  const { error } = await supabaseAdmin.from('ops_state').upsert({ key, value, saved_at: new Date().toISOString() });
  if (error) throw new Error(`ops_state write ${key}: ${error.message}`);
}

// Throws when the state can't be read: the caller must not start from an empty
// state and overwrite the season.
export const loadState = (season: string) => read<DefenseState>(stateKey(season));
export const saveState = (st: DefenseState) => write(stateKey(st.season), st);
export const saveView = (view: DefenseView) => write(VIEW_KEY, { savedAt: new Date().toISOString(), view } satisfies DefenseSaved);

// For the page: null = nothing saved yet (before the first pipeline run);
// 'unreachable' = the read failed (database down; local dev without access).
export async function readDefense(): Promise<DefenseSaved | null | 'unreachable'> {
  // DEFENSE_DEV_FILE=<path to a DefenseSaved JSON> shows saved data in local dev.
  if (process.env.NODE_ENV !== 'production' && process.env.DEFENSE_DEV_FILE) {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(process.env.DEFENSE_DEV_FILE, 'utf8')) as DefenseSaved;
  }
  try {
    return await read<DefenseSaved>(VIEW_KEY);
  } catch {
    return 'unreachable';
  }
}
