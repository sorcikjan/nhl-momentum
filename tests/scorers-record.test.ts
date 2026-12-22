import { describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/supabase', () => ({ supabaseAdmin: {} }));
import { addNight, emptyRecord, LIVE_MIN_NIGHTS, summarize } from '@/lib/scorers-record';
import { RECORD } from '@/lib/scorers';

const picks = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: `P Player${i + 1}`, team: 'AAA', chance: 0.45 - i * 0.02 }));
const night = (date: string) => ({ date, picks });

describe('addNight', () => {
  it('counts the top 10 who played, buckets every chance, and keeps last night', () => {
    // 2 didn't play (scratched): dropped, so 11 and 12 move into the top 10
    const played = new Set(picks.map(p => p.id).filter(id => id !== 2));
    const r = addNight(emptyRecord(), night('2026-12-22'), new Set([1, 3, 11]), played);
    expect(r.dates).toEqual(['2026-12-22']);
    expect(r.topTen).toEqual({ n: 10, scored: 3 });
    expect(r.all).toEqual({ n: 11, scored: 3 });
    expect(r.lastNight?.top.map(p => p.id)).toEqual([1, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(r.bins.reduce((a, b) => a + b.n, 0)).toBe(11);
    expect(r.bins.find(b => b.lo === 0.45)?.n).toBe(1); // .45
    expect(r.bins.find(b => b.lo === 0.4)?.n).toBe(1);  // .41 (.43 didn't play)
  });

  it('never counts a night twice', () => {
    const all = new Set(picks.map(p => p.id));
    const once = addNight(emptyRecord(), night('2026-12-22'), new Set([1]), all);
    expect(addNight(once, night('2026-12-22'), new Set([1]), all)).toBe(once);
  });

  it('a late regrade of an older night keeps the newest last night', () => {
    const all = new Set(picks.map(p => p.id));
    const r = addNight(addNight(emptyRecord(), night('2026-12-23'), new Set(), all), night('2026-12-22'), new Set(), all);
    expect(r.since).toBe('2026-12-22');
    expect(r.lastNight?.date).toBe('2026-12-23');
  });
});

describe('summarize', () => {
  it('shows the backtest until two weeks are graded, with last night if there is one', () => {
    const all = new Set(picks.map(p => p.id));
    const one = addNight(emptyRecord(), night('2026-12-22'), new Set([1]), all);
    const s = summarize(one, RECORD);
    expect(s).toMatchObject({ live: false, topTenPct: 37, basePct: 16, sinceLabel: 'Nov 1' });
    expect(s.calibration).toEqual([{ said: '20–25%', happened: 22 }, { said: '40–45%', happened: 41 }]);
    expect(s.lastNight?.date).toBe('2026-12-22');
  });

  it('switches to the live record after LIVE_MIN_NIGHTS', () => {
    const all = new Set(picks.map(p => p.id));
    let r = emptyRecord();
    for (let i = 0; i < LIVE_MIN_NIGHTS; i++) r = addNight(r, night(`2027-01-${String(i + 1).padStart(2, '0')}`), new Set([1, 2]), all);
    const s = summarize(r, RECORD);
    expect(s).toMatchObject({ live: true, topTenPct: 20, basePct: 17, sinceLabel: 'Jan 1' });
  });
});
