import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { RankRing, rankRingLabel } from '@/components/ranking/RankRing';
import { ranksOf, shownRanks } from '@/lib/ranks';

const ring = (ranks: Parameters<typeof RankRing>[0]['ranks'], size = 44) =>
  renderToStaticMarkup(<RankRing src="p.png" name="Cale Makar" team="COL" size={size} ranks={ranks} />);

describe('rank ring (agreed 2026-12-10)', () => {
  it('shows places up to 100, attack outside, defense inside', () => {
    expect(shownRanks({ defense: 3, attack: 8 })).toEqual([{ kind: 'attack', rank: 8 }, { kind: 'defense', rank: 3 }]);
    expect(shownRanks({ attack: 140, defense: null })).toEqual([]);
  });
  it('two rankings: two number pills, defense on the left', () => {
    const out = ring({ attack: 8, defense: 3 });
    expect(out.match(/data-rank-pill/g)).toHaveLength(2);
    expect(out).toMatch(/data-rank-pill="defense"[^>]*left:-4px/);
    expect(out).toMatch(/data-rank-pill="attack"[^>]*right:-4px/);
    expect(out).toContain('title="8th in attack, 3rd in defense"');
  });
  it('past 100 in everything: just the photo, no ring, no number', () => {
    const out = ring({ attack: 160 });
    expect(out).not.toContain('data-rank-pill');
    expect(out).not.toContain('box-shadow');
  });
  it('top 3 glows; 11–100 is a quiet pill on a dark ground', () => {
    expect(ring({ attack: 2 })).toMatch(/0 0 9px/);
    expect(ring({ attack: 42 })).toContain('background:var(--bg-raised);color:#ff5a24');
  });
  it('reads every map for one player', () => {
    expect(ranksOf(7, { attack: { 7: 12 }, defense: { 7: 4 } })).toEqual({ attack: 12, defense: 4 });
    expect(ranksOf(7, { attack: {} })).toBeUndefined();
    expect(rankRingLabel({ goalies: 1 })).toBe('1st in goalies');
  });
});
