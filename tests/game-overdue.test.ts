import { describe, expect, it } from 'vitest';
import { overdueUnrecorded, type GameRow } from '@/lib/game-overdue';

const now = Date.parse('2026-12-01T02:10:00Z');
const g = (id: number, start: string | null, state = 'LIVE', date = '2026-11-30'): GameRow =>
  ({ id, game_date: date, game_state: state, start_time_utc: start });

describe('overdueUnrecorded', () => {
  it('ignores games still in progress after midnight UTC', () => {
    expect(overdueUnrecorded([g(431, '2026-12-01T00:00:00Z'), g(435, '2026-12-01T02:30:00Z', 'PRE')], now)).toEqual([]);
  });
  it('flags a game long past its start that is still not final', () => {
    expect(overdueUnrecorded([g(430, '2026-11-30T18:00:00Z', 'FUT')], now).map(r => r.id)).toEqual([430]);
  });
  it('never flags recorded games', () => {
    expect(overdueUnrecorded([g(429, '2026-11-29T18:00:00Z', 'OFF')], now)).toEqual([]);
  });
  it('without a start time, uses the ET date', () => {
    expect(overdueUnrecorded([g(1, null, 'FUT', '2026-11-29'), g(2, null, 'FUT', '2026-11-30')], now).map(r => r.id)).toEqual([1]);
  });
});
