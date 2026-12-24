import { describe, expect, it } from 'vitest';
import { sitemapUrls, warmOrder, warmRank, shouldStop } from '../netlify/lib/prewarm';

const B = 'https://hockeymomentum.com';

describe('prewarm', () => {
  it('reads page URLs from a sitemap, not image entries, without duplicates', () => {
    const xml = `<urlset><url><loc>${B}</loc></url><url><loc> ${B}/hot </loc><image:image><image:loc>${B}/hot/week/2026-12-21/image</image:loc></image:image></url><url><loc>${B}/hot</loc></url><url><loc>${B}/a?x=1&amp;y=2</loc></url></urlset>`;
    expect(sitemapUrls(xml)).toEqual([B, `${B}/hot`, `${B}/a?x=1&y=2`]);
  });

  it('warms hubs and nation pages before teams, players and dated pages', () => {
    expect(warmRank(B)).toBe(0);
    expect(warmRank(`${B}/hot`)).toBe(1);
    expect(warmRank(`${B}/hot/defense`)).toBe(1);
    expect(warmRank(`${B}/cesi-v-nhl`)).toBe(1);
    expect(warmRank(`${B}/cesi-v-nhl/goly`)).toBe(2);
    expect(warmRank(`${B}/teams/52/winnipeg-jets`)).toBe(3);
    expect(warmRank(`${B}/players/8478402/connor-mcdavid`)).toBe(4);
    expect(warmRank(`${B}/games/2026020249/sjs-at-lak-1104`)).toBe(6);
    expect(warmRank(`${B}/predictions/2026-12-22`)).toBe(6);
    expect(warmRank(`${B}/hot/week/2026-12-21`)).toBe(6);
    const order = warmOrder([`${B}/players/1/a`, `${B}/games/1/x`, `${B}/teams/1/t`, `${B}/stats`, B]);
    expect(order).toEqual([B, `${B}/stats`, `${B}/teams/1/t`, `${B}/players/1/a`, `${B}/games/1/x`]);
  });

  it('stops after five failures in a row, not after scattered ones', () => {
    const ok = { status: 200 }, bad = { status: 503 }, timeout = { status: 0 };
    expect(shouldStop([bad, bad, ok, bad, bad])).toBe(false);
    expect(shouldStop([ok, bad, timeout, bad, bad, bad])).toBe(true);
    expect(shouldStop([{ status: 404 }, bad, bad, bad, bad])).toBe(false);
  });
});
