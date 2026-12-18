import { describe, expect, it } from 'vitest';
import { alignedCorrelation, CORRELATION_WINDOWS } from './correlation';
import type { SparklinePoint } from '@/types';

const HOUR = 3_600_000;
const T0 = Date.UTC(2026, 9, 7, 0, 0, 0);

/** Hourly series over `hours`, price from `f(i)`. */
function hourly(hours: number, f: (i: number) => number, offsetMs = 0): SparklinePoint[] {
  return Array.from({ length: hours }, (_, i) => ({ time: T0 + i * HOUR + offsetMs, price: f(i) }));
}

const wave = (i: number) => 3300 + 20 * Math.sin(i / 5) + i * 0.3;

describe('alignedCorrelation', () => {
  it('matches points by time, not by index', () => {
    // Gold has 168 hourly points; PAXG only the last 24. Index-matching would pair
    // gold's first day with PAXG's last day; time-matching pairs like with like.
    const gold = hourly(168, wave);
    const paxg = hourly(24, (i) => wave(i + 144) * 1.004).map((p, i) => ({ ...p, time: T0 + (i + 144) * HOUR }));
    const r = alignedCorrelation(gold, paxg, CORRELATION_WINDOWS['1d']);
    expect(r.overlap).toBeGreaterThanOrEqual(23);
    expect(r.value).toBeCloseTo(1, 5);
  });

  it('tolerates sub-bucket timestamp jitter', () => {
    const a = hourly(48, wave);
    const b = hourly(48, (i) => wave(i) + 1, 7 * 60_000);
    expect(alignedCorrelation(a, b, CORRELATION_WINDOWS['7d']).value).toBeCloseTo(1, 5);
  });

  it('returns null when the series barely overlap in time', () => {
    const crypto = hourly(168, wave);
    // A spot feed that only observed two quotes this session.
    const spot: SparklinePoint[] = [
      { time: T0 + 167 * HOUR, price: 3310 },
      { time: T0 + 167 * HOUR + 60_000, price: 3311 },
    ];
    const r = alignedCorrelation(spot, crypto, CORRELATION_WINDOWS['1d']);
    expect(r.value).toBeNull();
    expect(r.overlap).toBeLessThan(6);
  });

  it('returns null for a flat series rather than 0', () => {
    const flat = hourly(24, () => 3300);
    expect(alignedCorrelation(flat, hourly(24, wave), CORRELATION_WINDOWS['1d']).value).toBeNull();
  });

  it('detects inverse moves', () => {
    const a = hourly(24, wave);
    const b = hourly(24, (i) => 10_000 - wave(i));
    expect(alignedCorrelation(a, b, CORRELATION_WINDOWS['1d']).value).toBeCloseTo(-1, 5);
  });

  it('returns null for too-short input', () => {
    expect(alignedCorrelation([], hourly(24, wave), CORRELATION_WINDOWS['1d'])).toEqual({ value: null, overlap: 0 });
  });
});
