import { describe, expect, it } from 'vitest';
import { heatMinText, heatPointEvery, minText, minutesPerPoint, pointEvery, ppmToHeat } from '@/lib/heat';

describe('Heat shown as minutes per point', () => {
  it('turns points per minute into minutes per point', () => {
    expect(minutesPerPoint(0.125)).toBe(8);
    expect(minutesPerPoint(0)).toBeNull();
    expect(minutesPerPoint(null)).toBeNull();
  });

  it('writes minutes to one decimal, a dash without points, 99+ for the very slow', () => {
    expect(minText(1 / 12.4)).toBe('12.4 min');
    expect(minText(1 / 12.4, '')).toBe('12.4');
    expect(minText(0)).toBe('—');
    expect(minText(1 / 140)).toBe('99+ min');
  });

  it('keeps the order of Heat: hotter is fewer minutes', () => {
    const a = 0.09, b = 0.05;
    expect(ppmToHeat(a)).toBeGreaterThan(ppmToHeat(b));
    expect(minutesPerPoint(a)!).toBeLessThan(minutesPerPoint(b)!);
  });

  it('converts back from a Heat number when the ppm is not at hand', () => {
    expect(heatMinText(50)).toBe('17 min'); // 0.06 ppm
    expect(heatMinText(0)).toBe('—');
    expect(heatMinText(null)).toBe('—');
  });

  it('reads as a phrase', () => {
    expect(pointEvery(1 / 18)).toBe('a point every 18.0 min');
    expect(pointEvery(0)).toBe('no points');
    expect(heatPointEvery(50)).toBe('a point every 17 min');
  });
});
