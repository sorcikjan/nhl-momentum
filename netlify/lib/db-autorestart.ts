// Database guard: when the free Supabase instance hangs (it has, for 3–6 h on
// many mornings, even with almost no load from us), restart it through the
// Management API, then catch the pipeline up once it answers again.
//
// Pure decision logic, so it can be tested; netlify/functions/db-autorestart.mts does
// the probing, the restart call, the heal call and keeps the state in Blobs.

export type GuardState = {
  downSince: number | null;   // first failed probe of the current outage
  lastRestart: number | null; // when we last asked Supabase to restart
  healPending: boolean;       // an outage long enough to have cost pipeline runs
  okStreak: number;           // successful probes in a row since the last failure
  tokenOk?: boolean;          // the access token can read the project (checked daily)
  tokenCheckedAt?: number;
  lastProbeAt?: number;
  lastRestartResult?: string;
};

export type GuardAction = 'none' | 'restart' | 'heal';

export const DOWN_BEFORE_RESTART_MS = 10 * 60_000; // three failed 5-min probes
export const RESTART_COOLDOWN_MS = 2 * 3_600_000;  // never restart in a loop
export const OK_BEFORE_HEAL = 3;                   // ~15 min of good answers first

export const initialState: GuardState = { downSince: null, lastRestart: null, healPending: false, okStreak: 0 };

// The daily run starts at 08:00 UTC and does the same work; don't stack a heal on it.
export function inDailyRunWindow(now: number): boolean {
  const d = new Date(now);
  const min = d.getUTCHours() * 60 + d.getUTCMinutes();
  return min >= 7 * 60 + 30 && min < 8 * 60 + 45;
}

export function decide(prev: GuardState, up: boolean, now: number): { state: GuardState; action: GuardAction } {
  if (!up) {
    const downSince = prev.downSince ?? now;
    const longOutage = now - downSince >= DOWN_BEFORE_RESTART_MS;
    const state: GuardState = { ...prev, downSince, okStreak: 0, healPending: prev.healPending || longOutage };
    const cooledDown = prev.lastRestart == null || now - prev.lastRestart >= RESTART_COOLDOWN_MS;
    if (longOutage && cooledDown) return { state: { ...state, lastRestart: now }, action: 'restart' };
    return { state, action: 'none' };
  }
  const state: GuardState = { ...prev, downSince: null, okStreak: prev.okStreak + 1 };
  if (state.healPending && state.okStreak >= OK_BEFORE_HEAL && !inDailyRunWindow(now)) {
    return { state: { ...state, healPending: false }, action: 'heal' };
  }
  return { state, action: 'none' };
}

export const TOKEN_CHECK_EVERY_MS = 24 * 3_600_000;

// "https://<ref>.supabase.co" → "<ref>"
export function projectRef(url: string | undefined): string | null {
  const m = url?.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/);
  return m ? m[1] : null;
}
