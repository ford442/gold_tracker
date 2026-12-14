import { describe, expect, it } from 'vitest';
import {
  createMetalsCache,
  isPlausibleMetalPrice,
  parseGoldApiQuote,
  parseMetalpriceLatest,
  parseSymbolsParam,
} from './metalsProxy';

describe('parseSymbolsParam', () => {
  it('defaults to all, canonicalises, rejects unknown', () => {
    expect(parseSymbolsParam(null)).toEqual(['XAU', 'XAG', 'XPT', 'XPD']);
    expect(parseSymbolsParam('xag, XAU,XAU')).toEqual(['XAU', 'XAG']);
    expect(parseSymbolsParam('XAU,BTC')).toBeNull();
  });
});

describe('parseGoldApiQuote', () => {
  it('parses a valid body', () => {
    const q = parseGoldApiQuote({ symbol: 'XAU', currency: 'USD', price: 4112.8, updatedAt: '2026-10-07T10:44:00Z' }, 'XAU');
    expect(q).toEqual({ symbol: 'XAU', price: 4112.8, updatedAt: '2026-10-07T10:44:00.000Z' });
  });
  it('rejects mismatched symbol, non-USD, implausible', () => {
    expect(parseGoldApiQuote({ symbol: 'XAG', price: 4000 }, 'XAU')).toBeNull();
    expect(parseGoldApiQuote({ symbol: 'XAU', currency: 'EUR', price: 4000 }, 'XAU')).toBeNull();
    expect(parseGoldApiQuote({ symbol: 'XAU', price: 0.00024 }, 'XAU')).toBeNull();
    expect(parseGoldApiQuote(null, 'XAU')).toBeNull();
  });
});

describe('parseMetalpriceLatest', () => {
  it('prefers USDXXX and inverts otherwise', () => {
    const r = parseMetalpriceLatest({ success: true, timestamp: 1_760_000_000, rates: { USDXAU: 4112, XAG: 1 / 60 } }, ['XAU', 'XAG', 'XPT']);
    expect(r.XAU?.price).toBe(4112);
    expect(r.XAG?.price).toBeCloseTo(60);
    expect(r.XPT).toBeUndefined();
  });
  it('returns empty on failure', () => {
    expect(parseMetalpriceLatest({ success: false }, ['XAU'])).toEqual({});
  });
});

describe('isPlausibleMetalPrice / cache', () => {
  it('bands', () => {
    expect(isPlausibleMetalPrice('XAG', 60)).toBe(true);
    expect(isPlausibleMetalPrice('XAU', 60)).toBe(false);
  });
  it('ttl + stale', () => {
    let t = 0;
    const c = createMetalsCache(1000, () => t);
    const v = { source: 'gold-api' as const, fetchedAt: 'x', quotes: {} };
    c.set(['XAU'], v);
    expect(c.getFresh(['XAU'])).toBe(v);
    t = 2000;
    expect(c.getFresh(['XAU'])).toBeNull();
    expect(c.getStale(['XAU'])).toBe(v);
  });
});
