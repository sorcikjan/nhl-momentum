import { describe, it, expect } from 'vitest';
import { dailyScope, fullSweepOverdue, FULL_SWEEP_MAX_AGE_MS } from '@/lib/sweep-policy';

describe('dailyScope', () => {
  it('sweeps everything on the Monday 08:00 UTC run', () => {
    expect(dailyScope(Date.parse('2026-12-07T08:00:00Z'))).toBe('full'); // Monday
  });
  it('refreshes only what changed on other days', () => {
    expect(dailyScope(Date.parse('2026-12-02T08:00:00Z'))).toBe('daily'); // Wednesday
    expect(dailyScope(Date.parse('2026-12-06T08:00:00Z'))).toBe('daily'); // Sunday
  });
});

describe('fullSweepOverdue', () => {
  const now = Date.parse('2026-12-10T09:00:00Z');
  it('is quiet before the first full sweep is recorded', () => {
    expect(fullSweepOverdue(null, now)).toBe(false);
  });
  it('is fine within 8 days', () => {
    expect(fullSweepOverdue('2026-12-07T08:05:00Z', now)).toBe(false);
  });
  it('warns once the last full sweep is older than 8 days', () => {
    expect(fullSweepOverdue(new Date(now - FULL_SWEEP_MAX_AGE_MS - 1).toISOString(), now)).toBe(true);
  });
  it('warns on an unreadable record', () => {
    expect(fullSweepOverdue('garbage', now)).toBe(true);
  });
});

describe('pathList', () => {
  it('keeps absolute, short, unique paths, at most 500', async () => {
    const { pathList } = await import('@/lib/sweep-policy');
    expect(pathList(['/a', '/a', 'b', 5, '/' + 'x'.repeat(400), '/c'])).toEqual(['/a', '/c']);
    expect(pathList(Array.from({ length: 600 }, (_, i) => `/p${i}`))).toHaveLength(500);
    expect(pathList(undefined)).toEqual([]);
  });
});
