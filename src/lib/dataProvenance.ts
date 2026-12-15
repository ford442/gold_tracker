/**
 * Pure data-provenance logic: decides whether what's on screen is a live market
 * quote, a cached snapshot, or simulated demo data — and what the UI may do with it.
 *
 * One place answers "can I trust this price?" so labels, greying-out, and the
 * suppression of trade signals can never disagree. No React imports.
 */

import type { QuoteSource, VenueGoldSnapshot } from './venueQuotes';

export type DataTrust = 'live' | 'cached' | 'mock';

export interface PriceProvenanceInput {
  isMockData: boolean;
  isFromCache: boolean;
  /** Store-level time of the last accepted update (or snapshot save time when cached). */
  lastUpdated: number | null;
}

export interface PriceProvenance {
  trust: DataTrust;
  isMock: boolean;
  isCached: boolean;
  /** Values should be visually de-emphasised (greyed) — anything that is not live. */
  greyOut: boolean;
  /**
   * Trade suggestions, arbitrage alerts and execution controls may only run on live
   * data. Mock values would invent opportunities; cached values may have moved.
   */
  signalsAllowed: boolean;
  /** Short explanation shown wherever a signal was suppressed. */
  suppressedReason: string | null;
  asOf: number | null;
}

/** Mock wins over cached: a cached copy of simulated data is still simulated. */
export function derivePriceProvenance(input: PriceProvenanceInput): PriceProvenance {
  const trust: DataTrust = input.isMockData ? 'mock' : input.isFromCache ? 'cached' : 'live';
  const suppressedReason =
    trust === 'mock'
      ? 'Prices are simulated demo data, not market quotes.'
      : trust === 'cached'
        ? 'Prices are a saved snapshot, not current market quotes.'
        : null;
  return {
    trust,
    isMock: trust === 'mock',
    isCached: trust === 'cached',
    greyOut: trust !== 'live',
    signalsAllowed: trust === 'live',
    suppressedReason,
    asOf: input.lastUpdated,
  };
}

/** Human label for a per-price source tag (`PriceData.source`). */
export function sourceLabel(source: string | undefined, trust: DataTrust): string {
  if (trust === 'mock') return 'Simulated (demo data)';
  if (!source) return trust === 'cached' ? 'Saved snapshot' : 'Unknown source';
  const known: Record<string, string> = {
    coingecko: 'CoinGecko',
    'gold-api': 'gold-api.com',
    metalpriceapi: 'MetalPrice API',
    coinbase: 'Coinbase',
    kraken: 'Kraken',
  };
  const label = known[source] ?? source;
  return trust === 'cached' ? `${label} (saved)` : label;
}

/** `HH:MM:SS` in the viewer's locale, or an em dash when the time is unknown. */
export function formatAsOf(ts: number | null | undefined): string {
  if (ts == null || !Number.isFinite(ts)) return '—';
  return new Date(ts).toLocaleTimeString();
}

/** Provenance of one displayed price: its own stamp wins over the store-wide one. */
export function priceStamp(
  item: { asOf?: number; source?: string },
  provenance: PriceProvenance,
): { asOf: number | null; label: string } {
  return {
    asOf: item.asOf ?? provenance.asOf,
    label: sourceLabel(item.source, provenance.trust),
  };
}

export type VenueQuoteTrust = 'loading' | 'live' | 'partial' | 'estimated' | 'mock' | 'none';

export interface VenueTrust {
  trust: VenueQuoteTrust;
  /** Badge text. "LIVE" only when every leg came straight from a venue. */
  label: string;
  /** Arbitrage maths on these quotes may be shown as an actionable signal. */
  signalsAllowed: boolean;
  greyOut: boolean;
}

/**
 * Honest label for the cross-venue monitor. The old badge said LIVE whenever the
 * fan-out wasn't wholesale mock — including while still loading and when some legs
 * were only estimated from index prices.
 */
export function deriveVenueTrust(args: {
  snapshots: VenueGoldSnapshot[];
  /** Fan-out fell back to fixtures. */
  isMock: boolean;
  /** Store-level simulated prices; venue quotes derived from them are simulated too. */
  pricesAreMock: boolean;
  loaded: boolean;
}): VenueTrust {
  if (args.isMock || args.pricesAreMock) {
    return { trust: 'mock', label: 'MOCK', signalsAllowed: false, greyOut: true };
  }
  if (!args.loaded) {
    return { trust: 'loading', label: 'LOADING', signalsAllowed: false, greyOut: false };
  }

  const counts: Record<QuoteSource, number> = { live: 0, estimated: 0, mock: 0 };
  for (const s of args.snapshots) {
    for (const leg of [s.paxgUsd, s.xautUsd, s.paxgXautDirect]) {
      if (leg) counts[leg.source] += 1;
    }
  }

  if (counts.mock > 0) return { trust: 'mock', label: 'MOCK', signalsAllowed: false, greyOut: true };
  if (counts.live === 0 && counts.estimated === 0) {
    return { trust: 'none', label: 'NO DATA', signalsAllowed: false, greyOut: true };
  }
  if (counts.live === 0) {
    return { trust: 'estimated', label: 'EST. ONLY', signalsAllowed: false, greyOut: true };
  }
  if (counts.estimated > 0) {
    return { trust: 'partial', label: 'PARTIAL LIVE', signalsAllowed: true, greyOut: false };
  }
  return { trust: 'live', label: 'LIVE', signalsAllowed: true, greyOut: false };
}
