import { useEffect, useCallback, useRef } from 'react';
import { usePriceStore } from '@/store/priceStore';
import { useSettingsStore } from '@/store/settingsStore';
import { fetchCryptoPrices, fetchSpotMetals, type SpotMetalsResult } from '@lib/api';
import { loadPriceSnapshot, savePriceSnapshot } from '@lib/priceSnapshot';
import { DASHBOARD_PRICE_ASSET_IDS } from '@lib/assets';
import { recordObservabilityEvent } from '@lib/observability';
import {
  createPriceTransport,
  ticksToPricePatches,
  type PriceTransport,
} from '@lib/priceTransport';

const POLL_INTERVAL = 60_000;
const METALS_POLL_INTERVAL = 60_000;

/** Write metals to the store; a failed poll keeps the last real quote rather than blanking it. */
function applyMetals(result: SpotMetalsResult): void {
  const store = usePriceStore.getState();
  if (result.gold) store.setGoldSpot(result.gold);
  if (result.others.length > 0) store.setOtherMetals(result.others);
  if (result.source) store.setMetalsSource(result.source);
}

function applySnapshotIfAvailable(): boolean {
  const snapshot = loadPriceSnapshot();
  if (!snapshot) return false;
  usePriceStore.getState().hydrateFromSnapshot(snapshot);
  return true;
}

export function useGoldPrices() {
  const priceTransportMode = useSettingsStore((s) => s.priceTransportMode);
  const {
    setPrices,
    patchPrices,
    setLoading,
    setError,
    setIsMockData,
    setTransportMeta,
  } = usePriceStore();

  const transportRef = useRef<PriceTransport | null>(null);
  const metalsTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hydratedRef = useRef(false);
  const isMockRef = useRef(false);
  const modeRef = useRef(priceTransportMode);
  modeRef.current = priceTransportMode;

  const fetchMetalsOnly = useCallback(async () => {
    if (!navigator.onLine) return;
    const start = performance.now();
    try {
      const metals = await fetchSpotMetals(import.meta.env.VITE_METALPRICE_API_KEY);
      applyMetals(metals);
      const state = usePriceStore.getState();
      savePriceSnapshot({
        prices: state.prices,
        goldSpot: state.goldSpot,
        otherMetals: state.otherMetals,
        isMockData: state.isMockData,
      });
      recordObservabilityEvent({
        kind: 'price_fetch',
        severity: metals.gold ? 'info' : 'warn',
        ok: metals.gold !== null,
        source: metals.source ?? 'metals-unavailable',
        action: 'poll',
        latencyMs: performance.now() - start,
        detail: metals.gold
          ? `Spot metals updated: gold $${metals.gold.price.toFixed(2)} (${metals.source})`
          : 'Spot metals unavailable from every source; retaining previous values',
      });
    } catch {
      recordObservabilityEvent({
        kind: 'price_fetch',
        severity: 'warn',
        ok: false,
        source: 'metals',
        action: 'poll',
        detail: 'Spot metals poll failed; retaining previous snapshot',
      });
    }
  }, []);

  const bootstrapRest = useCallback(async () => {
    const mode = modeRef.current;
    if (!navigator.onLine) {
      if (applySnapshotIfAvailable()) {
        setError(null);
        setTransportMeta({ kind: 'offline', mode });
        recordObservabilityEvent({
          kind: 'price_fetch',
          severity: 'warn',
          ok: true,
          source: 'offline-snapshot',
          action: 'hydrate',
          detail: 'Offline: hydrated prices from local snapshot',
        });
      } else {
        setError('Offline — no cached prices available');
        setTransportMeta({ kind: 'offline', mode });
        recordObservabilityEvent({
          kind: 'price_fetch',
          severity: 'error',
          ok: false,
          source: 'offline-snapshot',
          action: 'hydrate',
          detail: 'Offline: no cached price snapshot available',
        });
      }
      setLoading(false);
      isMockRef.current = usePriceStore.getState().isMockData;
      return;
    }

    setLoading(true);
    const start = performance.now();
    try {
      const [prices, metals] = await Promise.all([
        fetchCryptoPrices(),
        fetchSpotMetals(import.meta.env.VITE_METALPRICE_API_KEY),
      ]);
      const isMock = '__mock' in prices && prices.__mock === true;
      isMockRef.current = isMock;
      setIsMockData(isMock);
      setPrices(prices);
      applyMetals(metals);
      setError(null);
      const gold = usePriceStore.getState().goldSpot;

      savePriceSnapshot({
        prices,
        goldSpot: gold,
        otherMetals: usePriceStore.getState().otherMetals,
        isMockData: isMock,
      });

      const cryptoCount = Object.keys(prices).filter((k) => !k.startsWith('__')).length;
      recordObservabilityEvent({
        kind: 'price_fetch',
        severity: 'info',
        ok: true,
        source: `${isMock ? 'mock-crypto' : 'coingecko'}+${metals.source ?? 'metals-unavailable'}`,
        action: 'poll',
        latencyMs: performance.now() - start,
        detail: `REST price poll: ${cryptoCount} crypto assets, spot gold ${gold ? `$${gold.price.toFixed(2)}` : 'unavailable'} (crypto ${isMock ? 'mock' : 'live'}, metals ${metals.source ?? 'unavailable'})`,
        meta: { isMock, cryptoCount },
      });
    } catch (err) {
      const restored = applySnapshotIfAvailable();
      isMockRef.current = usePriceStore.getState().isMockData;
      const errorMsg = err instanceof Error ? err.message : 'Failed to fetch prices';
      setError(restored ? null : errorMsg);
      recordObservabilityEvent({
        kind: 'price_fetch',
        severity: restored ? 'warn' : 'error',
        ok: false,
        source: 'rest-poll',
        action: 'poll',
        latencyMs: performance.now() - start,
        detail: `REST price poll failed: ${errorMsg}${restored ? ' (restored from snapshot)' : ''}`,
      });
    } finally {
      setLoading(false);
    }
  }, [setPrices, setLoading, setError, setIsMockData, setTransportMeta]);

  const stopTransport = useCallback(() => {
    transportRef.current?.stop();
    transportRef.current = null;
    if (metalsTimerRef.current) {
      clearInterval(metalsTimerRef.current);
      metalsTimerRef.current = null;
    }
  }, []);

  const startTransport = useCallback(() => {
    stopTransport();

    const mode = modeRef.current;
    if (!navigator.onLine) {
      setTransportMeta({ kind: 'offline', mode });
      return;
    }

    const transport = createPriceTransport({
      mode,
      pollIntervalMs: POLL_INTERVAL,
      isMock: isMockRef.current,
      isOnline: () => navigator.onLine,
      onPoll: () => void bootstrapRest(),
      onTicks: (ticks) => {
        const patches = ticksToPricePatches(ticks);
        if (Object.keys(patches).length > 0) patchPrices(patches);
      },
    });

    transport.subscribe(DASHBOARD_PRICE_ASSET_IDS);
    transport.start();
    transportRef.current = transport;

    const status = transport.getStatus();
    setTransportMeta({
      kind: isMockRef.current ? 'mock' : status.kind,
      mode,
    });

    if (mode !== 'poll') {
      metalsTimerRef.current = setInterval(() => void fetchMetalsOnly(), METALS_POLL_INTERVAL);
    }
  }, [stopTransport, bootstrapRest, patchPrices, setTransportMeta, fetchMetalsOnly]);

  const refetch = useCallback(async () => {
    await bootstrapRest();
    startTransport();
  }, [bootstrapRest, startTransport]);

  useEffect(() => {
    if (!hydratedRef.current) {
      hydratedRef.current = true;
      if (!navigator.onLine) {
        applySnapshotIfAvailable();
      }
    }

    void bootstrapRest().then(() => {
      startTransport();
    });

    return () => stopTransport();
  }, [bootstrapRest, startTransport, stopTransport, priceTransportMode]);

  useEffect(() => {
    const tick = setInterval(() => {
      const t = transportRef.current;
      if (!t) return;
      const status = t.getStatus();
      setTransportMeta({
        kind: isMockRef.current ? 'mock' : status.kind,
        mode: modeRef.current,
      });
    }, 2_000);
    return () => clearInterval(tick);
  }, [setTransportMeta]);

  return { refetch };
}
