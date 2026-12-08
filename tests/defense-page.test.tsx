import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DefenseHotBody } from '@/components/hot/DefenseHotBody';
import type { DefenseRow } from '@/lib/defense';

const row = (playerId: number, name: string, pos: string, rel: number, seasonRel: number | null): DefenseRow =>
  ({ rank: 0, playerId, name, team: 'MIN', pos, href: `/players/${playerId}/x`, rel, seasonRel, toiPerGame: 17.6, games: 5 });

describe('/hot/defense', () => {
  it('leads with the share of shots against, next to his season', () => {
    const html = renderToStaticMarkup(<DefenseHotBody updated="DEC 8" view={{ asOf: '2026-12-07', rows: [
      row(1, 'Zach Bogosian', 'D', -0.394, 0.05), row(2, 'Dougie Hamilton', 'D', 0.49, 0.15),
    ] }} />);
    expect(html).toContain('Zach Bogosian leads: 39% fewer shot attempts against');
    expect(html).toContain('Opponents shoot 39% less');
    expect(html).toContain('Season: 5% more');
    expect(html).toContain('Opponents shoot 49% more');
    expect(html).toContain('18 min a game at 5-on-5');
    expect(html).toContain('1st of 2');
  });

  it('says the ranking is being built before the first run', () => {
    expect(renderToStaticMarkup(<DefenseHotBody updated="DEC 8" view={null} />)).toContain('being built');
  });
});
