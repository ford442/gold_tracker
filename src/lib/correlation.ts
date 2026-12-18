/**
 * Time-aligned correlation for the short-term matrix (pure, no React).
 *
 * The old matrix took "the last N points" of each sparkline and fed them to
 * Pearson index-by-index. Crypto sparklines are hourly over 7 days, while a
 * keyless spot-gold feed only has the handful of quotes observed this session,
 * so point i of one series and point i of the other were hours or days apart.
 * That is how Gold–PAXG came out near zero (or negative) when it is ~+1.
 *
 * Here both series are bucketed onto the same clock, only buckets present in
 * both are compared, and too little overlap yields `null` ("not enough data")
 * rather than a number.
 */
import type { CorrelationPeriod, SparklinePoint } from '@/types';
import { pearsonCorrelation } from './utils';

const HOUR_MS = 3_600_000;

export interface CorrelationWindow {
  /** How far back from the newest point to look. */
  windowMs: number;
  /** Points are snapped to buckets of this size before matching. */
  bucketMs: number;
}

export const CORRELATION_WINDOWS: Record<CorrelationPeriod, CorrelationWindow> = {
  '1h': { windowMs: HOUR_MS, bucketMs: 5 * 60_000 },
  '1d': { windowMs: 24 * HOUR_MS, bucketMs: HOUR_MS },
  '7d': { windowMs: 7 * 24 * HOUR_MS, bucketMs: HOUR_MS },
  '30d': { windowMs: 30 * 24 * HOUR_MS, bucketMs: 4 * HOUR_MS },
};

/** Fewer shared buckets than this and a correlation is noise, so none is reported. */
export const MIN_CORRELATION_OVERLAP = 6;

export interface AlignedCorrelation {
  /** Pearson r on time-matched prices, or null when there is not enough overlap or no variance. */
  value: number | null;
  /** Number of time buckets both series had a price in. */
  overlap: number;
}

/** Last price per bucket, keyed by bucket index. */
function bucketize(points: SparklinePoint[], bucketMs: number, fromMs: number): Map<number, number> {
  const out = new Map<number, number>();
  const sorted = [...points].sort((a, b) => a.time - b.time);
  for (const p of sorted) {
    if (p.time < fromMs || !Number.isFinite(p.price) || !Number.isFinite(p.time)) continue;
    out.set(Math.floor(p.time / bucketMs), p.price);
  }
  return out;
}

function variance(xs: number[]): number {
  const m = xs.reduce((s, x) => s + x, 0) / xs.length;
  return xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length;
}

export function alignedCorrelation(
  a: SparklinePoint[],
  b: SparklinePoint[],
  window: CorrelationWindow,
  minOverlap = MIN_CORRELATION_OVERLAP,
): AlignedCorrelation {
  if (a.length < 2 || b.length < 2) return { value: null, overlap: 0 };
  const latest = Math.max(...a.map((p) => p.time), ...b.map((p) => p.time));
  const from = latest - window.windowMs;
  const ba = bucketize(a, window.bucketMs, from);
  const bb = bucketize(b, window.bucketMs, from);

  const xs: number[] = [];
  const ys: number[] = [];
  for (const key of [...ba.keys()].sort((x, y) => x - y)) {
    const y = bb.get(key);
    if (y === undefined) continue;
    xs.push(ba.get(key)!);
    ys.push(y);
  }

  const overlap = xs.length;
  if (overlap < minOverlap) return { value: null, overlap };
  // A flat series (e.g. a placeholder line) has no correlation, not r = 0.
  if (variance(xs) === 0 || variance(ys) === 0) return { value: null, overlap };
  return { value: pearsonCorrelation(xs, ys), overlap };
}
