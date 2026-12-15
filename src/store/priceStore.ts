import { create } from 'zustand';
import type { PriceData, GoldSpot, MetalSpot } from '@/types';
import type { PricePatch, PriceTransportMode, TransportKind } from '@lib/priceTransport';

interface PriceStore {
  prices: Record<string, PriceData>;
  goldSpot: GoldSpot | null;
  otherMetals: MetalSpot[];
  lastUpdated: number | null;
  isLoading: boolean;
  error: string | null;
  isMockData: boolean;
  /** Upstream that served the current spot metals this session (null = none fetched live). */
  metalsSource: string | null;
  /** True when current prices were restored from localStorage snapshot. */
  isFromCache: boolean;
  /** Timestamp of the snapshot used when isFromCache is true. */
  snapshotSavedAt: number | null;
  transportKind: TransportKind;
  priceTransportMode: PriceTransportMode;
  setPrices: (prices: Record<string, PriceData>) => void;
  patchPrices: (patches: Record<string, PricePatch>) => void;
  setGoldSpot: (spot: GoldSpot) => void;
  setOtherMetals: (metals: MetalSpot[]) => void;
  setMetalsSource: (source: string | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  setIsMockData: (isMock: boolean) => void;
  setTransportMeta: (meta: { kind: TransportKind; mode: PriceTransportMode }) => void;
  hydrateFromSnapshot: (payload: {
    prices: Record<string, PriceData>;
    goldSpot: GoldSpot | null;
    otherMetals: MetalSpot[];
    savedAt: number;
    isMockData: boolean;
  }) => void;
}

export const usePriceStore = create<PriceStore>((set) => ({
  prices: {},
  goldSpot: null,
  otherMetals: [],
  lastUpdated: null,
  isLoading: false,
  error: null,
  isMockData: false,
  metalsSource: null,
  isFromCache: false,
  snapshotSavedAt: null,
  transportKind: 'poll',
  priceTransportMode: 'auto',
  setPrices: (prices) => set({
    prices,
    lastUpdated: Date.now(),
    isLoading: false,
    isFromCache: false,
    snapshotSavedAt: null,
  }),
  setGoldSpot: (goldSpot) => set({ goldSpot }),
  setOtherMetals: (otherMetals) => set({ otherMetals }),
  setMetalsSource: (metalsSource) => set({ metalsSource }),
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error, isLoading: false }),
  setIsMockData: (isMockData) => set({ isMockData }),
  patchPrices: (patches) => set((state) => {
    const nextPrices = { ...state.prices };
    let changed = false;
    for (const [id, patch] of Object.entries(patches)) {
      const existing = nextPrices[id];
      if (existing && existing.price !== patch.price) {
        nextPrices[id] = { ...existing, price: patch.price, asOf: patch.asOf, source: patch.source };
        changed = true;
      }
    }
    if (!changed) return state;
    return {
      prices: nextPrices,
      lastUpdated: Date.now(),
      isFromCache: false,
      snapshotSavedAt: null,
    };
  }),
  setTransportMeta: ({ kind, mode }) => set({
    transportKind: kind,
    priceTransportMode: mode,
  }),
  hydrateFromSnapshot: (payload) => set({
    prices: payload.prices,
    goldSpot: payload.goldSpot,
    otherMetals: payload.otherMetals,
    lastUpdated: payload.savedAt,
    snapshotSavedAt: payload.savedAt,
    isFromCache: true,
    isMockData: payload.isMockData,
    isLoading: false,
  }),
}));
