import { describe, expect, it } from 'vitest';
import { careerKey, doneKey, previousSeason } from '@/lib/career-base';

describe('career base', () => {
  it('names the season before', () => {
    expect(previousSeason('20262027')).toBe('20252026');
    expect(previousSeason('20002001')).toBe('19992000');
  });
  it('keys one row per player per season', () => {
    expect(careerKey('20262027', 8478402)).toBe('career/20262027/8478402');
    expect(doneKey('20262027')).toBe('career/20262027/done');
  });
});
