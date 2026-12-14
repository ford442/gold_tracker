import { describe, expect, it } from 'vitest';
import { referenceGoldPrice } from './goldReference';

describe('referenceGoldPrice', () => {
  it('prefers spot, then PAXG, then XAUT', () => {
    expect(referenceGoldPrice({ price: 4112 }, { 'pax-gold': { price: 4100 } })).toBe(4112);
    expect(referenceGoldPrice(null, { 'pax-gold': { price: 4100 }, 'tether-gold': { price: 4105 } })).toBe(4100);
    expect(referenceGoldPrice(undefined, { 'tether-gold': { price: 4105 } })).toBe(4105);
  });
  it('returns null rather than a hardcoded fallback', () => {
    expect(referenceGoldPrice(null, {})).toBeNull();
    expect(referenceGoldPrice({ price: 0 }, { 'pax-gold': { price: NaN } })).toBeNull();
  });
});
