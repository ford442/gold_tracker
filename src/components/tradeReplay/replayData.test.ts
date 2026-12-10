import { describe, expect, it } from 'vitest';
import { addProjections, computeReplayStats, formatReplayTime, generateReplayData } from './replayData';

describe('trade replay data', () => {
  const start = Date.UTC(2026, 9, 6, 12);
  const points = [100, 105, 90, 110, 108].map((price, i) => ({
    time: start + i * 3600000,
    price,
  }));

  it('retains timestamps for distinct intraday ticks and trade markers', () => {
    const { data, trades } = generateReplayData(points);
    expect(data.map((point) => point.time)).toEqual(points.map((point) => point.time));
    expect(formatReplayTime(data[0].time, '1W')).not.toBe(formatReplayTime(data[1].time, '1W'));
    expect(trades.map((trade) => trade.time)).toEqual([points[1].time, points[3].time]);
    expect(formatReplayTime(addProjections(data).at(-1)!.time, '1W')).toBe('+5d');
  });

  it('uses the selected asset current price for current and since-entry statistics', () => {
    const { data, trades } = generateReplayData(points);
    const live = computeReplayStats(data, trades, 120);
    expect(live.stats.current).toBe(120);
    expect(live.stats.sinceEntry).toBeCloseTo((120 - 105) / 105 * 100);
    expect(live.stats.high).toBe(110);
    expect(computeReplayStats(data, trades).stats.current).toBe(108);
    expect(computeReplayStats(data, trades, NaN).stats.current).toBe(108);
    expect(computeReplayStats([], []).stats.high).toBe(0);
  });
});
