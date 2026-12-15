import { describe, it, expect } from 'vitest';
import {
  deriveVenueTrust,
  derivePriceProvenance,
  formatAsOf,
  priceStamp,
  sourceLabel,
} from './dataProvenance';
import type { QuoteSource, VenueGoldSnapshot } from './venueQuotes';

function leg(source: QuoteSource) {
  return { bid: 100, ask: 101, mid: 100.5, ts: 1, source };
}

function snap(paxg: QuoteSource, xaut?: QuoteSource): VenueGoldSnapshot {
  return {
    venueId: 'coinbase',
    paxgUsd: leg(paxg),
    ...(xaut ? { xautUsd: leg(xaut) } : {}),
  };
}

describe('derivePriceProvenance', () => {
  it('live data may drive signals and is not greyed', () => {
    const p = derivePriceProvenance({ isMockData: false, isFromCache: false, lastUpdated: 5 });
    expect(p).toMatchObject({
      trust: 'live', signalsAllowed: true, greyOut: false, suppressedReason: null, asOf: 5,
    });
  });

  it('mock data suppresses signals and greys out', () => {
    const p = derivePriceProvenance({ isMockData: true, isFromCache: false, lastUpdated: 5 });
    expect(p.trust).toBe('mock');
    expect(p.isMock).toBe(true);
    expect(p.signalsAllowed).toBe(false);
    expect(p.greyOut).toBe(true);
    expect(p.suppressedReason).toMatch(/simulated/i);
  });

  it('cached snapshots suppress signals too', () => {
    const p = derivePriceProvenance({ isMockData: false, isFromCache: true, lastUpdated: 5 });
    expect(p.trust).toBe('cached');
    expect(p.signalsAllowed).toBe(false);
    expect(p.suppressedReason).toMatch(/snapshot/i);
  });

  it('a cached copy of mock data is still mock', () => {
    const p = derivePriceProvenance({ isMockData: true, isFromCache: true, lastUpdated: 5 });
    expect(p.trust).toBe('mock');
  });
});

describe('sourceLabel / priceStamp / formatAsOf', () => {
  it('never names an upstream for mock data', () => {
    expect(sourceLabel('coingecko', 'mock')).toBe('Simulated (demo data)');
  });

  it('maps known upstreams and flags saved copies', () => {
    expect(sourceLabel('coingecko', 'live')).toBe('CoinGecko');
    expect(sourceLabel('gold-api', 'cached')).toBe('gold-api.com (saved)');
    expect(sourceLabel(undefined, 'cached')).toBe('Saved snapshot');
    expect(sourceLabel(undefined, 'live')).toBe('Unknown source');
    expect(sourceLabel('somewhere', 'live')).toBe('somewhere');
  });

  it('prefers the per-price stamp over the store-wide one', () => {
    const prov = derivePriceProvenance({ isMockData: false, isFromCache: false, lastUpdated: 100 });
    expect(priceStamp({ asOf: 50, source: 'coingecko' }, prov)).toEqual({ asOf: 50, label: 'CoinGecko' });
    expect(priceStamp({}, prov).asOf).toBe(100);
  });

  it('formats unknown times as an em dash', () => {
    expect(formatAsOf(null)).toBe('—');
    expect(formatAsOf(undefined)).toBe('—');
    expect(formatAsOf(Number.NaN)).toBe('—');
    expect(formatAsOf(0)).not.toBe('—');
  });
});

describe('deriveVenueTrust', () => {
  const base = { isMock: false, pricesAreMock: false, loaded: true };

  it('is LOADING (not LIVE) before the first fetch lands', () => {
    const t = deriveVenueTrust({ ...base, snapshots: [], loaded: false });
    expect(t.label).toBe('LOADING');
    expect(t.signalsAllowed).toBe(false);
  });

  it('is MOCK when the fan-out fell back to fixtures', () => {
    const t = deriveVenueTrust({ ...base, snapshots: [snap('mock')], isMock: true });
    expect(t).toMatchObject({ label: 'MOCK', signalsAllowed: false, greyOut: true });
  });

  it('is MOCK when store prices are simulated, even if a stale live result is held', () => {
    const t = deriveVenueTrust({ ...base, snapshots: [snap('live', 'live')], pricesAreMock: true });
    expect(t.label).toBe('MOCK');
    expect(t.signalsAllowed).toBe(false);
  });

  it('is MOCK when any single leg is mock', () => {
    const t = deriveVenueTrust({ ...base, snapshots: [snap('live', 'mock')] });
    expect(t.trust).toBe('mock');
  });

  it('is LIVE only when every leg is live', () => {
    const t = deriveVenueTrust({ ...base, snapshots: [snap('live', 'live')] });
    expect(t).toMatchObject({ label: 'LIVE', signalsAllowed: true, greyOut: false });
  });

  it('does not call a mix of live and estimated legs LIVE', () => {
    const t = deriveVenueTrust({ ...base, snapshots: [snap('live', 'estimated')] });
    expect(t.label).toBe('PARTIAL LIVE');
  });

  it('estimated-only quotes cannot drive signals', () => {
    const t = deriveVenueTrust({ ...base, snapshots: [snap('estimated', 'estimated')] });
    expect(t).toMatchObject({ trust: 'estimated', signalsAllowed: false, greyOut: true });
  });

  it('reports NO DATA when nothing came back', () => {
    const t = deriveVenueTrust({ ...base, snapshots: [] });
    expect(t).toMatchObject({ trust: 'none', signalsAllowed: false });
  });
});
