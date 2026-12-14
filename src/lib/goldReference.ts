import type { GoldSpot, PriceData } from '@/types';

/**
 * Best available live USD/oz gold reference: spot XAU, else the gold-backed
 * tokens (PAXG, then XAUT). Returns null when nothing live is loaded — callers
 * must show "unavailable" rather than invent a number.
 */
export function referenceGoldPrice(
  goldSpot: Pick<GoldSpot, 'price'> | null | undefined,
  prices: Record<string, Pick<PriceData, 'price'> | undefined>,
): number | null {
  for (const p of [goldSpot?.price, prices['pax-gold']?.price, prices['tether-gold']?.price]) {
    if (typeof p === 'number' && Number.isFinite(p) && p > 0) return p;
  }
  return null;
}
