import { describe, it, expect } from 'vitest';
import { mergeIce, reportUrl, PAGE } from '@/lib/skater-ice';

describe('mergeIce', () => {
  it('joins both reports on game and player', () => {
    const rows = mergeIce(
      [{ gameId: 1, playerId: 10, ppTimeOnIce: 152, shTimeOnIce: 61 }],
      [{ gameId: 1, playerId: 10, hits: 3, blockedShots: 2 }],
    );
    expect(rows).toEqual([{ game_id: 1, player_id: 10, pp_toi_seconds: 152, sh_toi_seconds: 61, hits: 3, blocked_shots: 2 }]);
  });
  it('keeps a player found in one report, the other fields 0', () => {
    const rows = mergeIce([], [{ gameId: 2, playerId: 11, hits: 1, blockedShots: null }]);
    expect(rows).toEqual([{ game_id: 2, player_id: 11, pp_toi_seconds: 0, sh_toi_seconds: 0, hits: 1, blocked_shots: 0 }]);
  });
  it('rounds fractional seconds', () => {
    expect(mergeIce([{ gameId: 3, playerId: 12, ppTimeOnIce: 59.6, shTimeOnIce: 0 }], [])[0].pp_toi_seconds).toBe(60);
  });
});

describe('reportUrl', () => {
  it('asks for regular-season games in the date range, one page', () => {
    const u = decodeURIComponent(reportUrl('timeonice', '2026-11-24', '2026-12-01', 200));
    expect(u).toContain('/skater/timeonice?');
    expect(u).toContain(`start=200&limit=${PAGE}`);
    // canonical shape the NHL stats API requires since Dec 2026 (lib/nhl-stats-api.ts)
    expect(u).toContain('gameDate<="2026-12-01 23:59:59" and gameDate>="2026-11-24" and gameTypeId=2');
  });
});
