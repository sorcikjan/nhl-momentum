import { getStore } from '@netlify/blobs';
import type { Story } from './what-changed';

// Where /api/ingest/what-changed saves the day's stories, and the homepage's
// read of them. Blobs, not the database: the homepage makes no query for this.
export const WHAT_CHANGED_STORE = 'ops';
export const WHAT_CHANGED_KEY = 'home/what-changed';
export type WhatChangedSaved = { through: string; savedAt: string; stories: Story[] };

// Stories older than this aren't "what changed" any more: hide the section.
const MAX_AGE_MS = 4 * 86_400_000;

// Never holds up or breaks a render: missing store (local dev), a slow call or
// stale stories all mean "no section".
export async function readWhatChanged(now = Date.now()): Promise<Story[]> {
  try {
    const saved = await Promise.race([
      getStore({ name: WHAT_CHANGED_STORE }).get(WHAT_CHANGED_KEY, { type: 'json' }) as Promise<WhatChangedSaved | null>,
      new Promise<null>(resolve => setTimeout(() => resolve(null), 1_500)),
    ]);
    if (!saved?.stories?.length) return [];
    if (now - Date.parse(saved.savedAt) > MAX_AGE_MS) return [];
    return saved.stories;
  } catch {
    return [];
  }
}
