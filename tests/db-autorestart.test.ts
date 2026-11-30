import { describe, expect, it } from 'vitest';
import { decide, initialState, projectRef, type GuardState } from '../netlify/lib/db-autorestart';

const MIN = 60_000;
const t0 = Date.parse('2026-11-30T06:30:00Z');

function run(probes: boolean[], start = t0, from: GuardState = initialState) {
  let state = from;
  const actions: string[] = [];
  probes.forEach((up, i) => {
    const r = decide(state, up, start + i * 5 * MIN);
    state = r.state;
    actions.push(r.action);
  });
  return { state, actions };
}

describe('db autorestart', () => {
  it('restarts after 10 minutes down, not before', () => {
    expect(run([false, false, false]).actions).toEqual(['none', 'none', 'restart']);
  });

  it('a single good probe resets the outage clock', () => {
    expect(run([false, false, true, false, false]).actions).toEqual(['none', 'none', 'none', 'none', 'none']);
  });

  it('does not restart again within 2 hours', () => {
    const { actions } = run(Array(20).fill(false));
    expect(actions.filter(a => a === 'restart')).toHaveLength(1);
    const long = run(Array(30).fill(false)).actions; // 0..145 min
    expect(long.filter(a => a === 'restart')).toHaveLength(2);
  });

  it('heals once after three good probes following a long outage', () => {
    const { actions, state } = run([false, false, false, true, true, true, true]);
    expect(actions).toEqual(['none', 'none', 'restart', 'none', 'none', 'heal', 'none']);
    expect(state.healPending).toBe(false);
  });

  it('no heal after a short blip', () => {
    expect(run([false, true, true, true, true]).actions).not.toContain('heal');
  });

  it('waits with the heal while the 08:00 daily run is due', () => {
    const start = Date.parse('2026-11-30T07:10:00Z');
    const { actions } = run([false, false, false, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true], start);
    const healAt = actions.indexOf('heal');
    expect(new Date(start + healAt * 5 * MIN).toISOString()).toBe('2026-11-30T08:45:00.000Z');
  });

  it('reads the project ref from the Supabase URL', () => {
    expect(projectRef('https://abcd1234.supabase.co')).toBe('abcd1234');
    expect(projectRef('https://example.com')).toBeNull();
    expect(projectRef(undefined)).toBeNull();
  });
});
