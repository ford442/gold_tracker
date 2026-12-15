import { useMemo } from 'react';
import { usePriceStore } from '@/store/priceStore';
import { derivePriceProvenance, type PriceProvenance } from '@lib/dataProvenance';

/**
 * Is what's on screen live, cached, or simulated? Single subscription point for
 * labels, grey-out, and signal suppression (see `lib/dataProvenance.ts`).
 */
export function useDataProvenance(): PriceProvenance {
  const isMockData = usePriceStore((s) => s.isMockData);
  const isFromCache = usePriceStore((s) => s.isFromCache);
  const lastUpdated = usePriceStore((s) => s.lastUpdated);
  return useMemo(
    () => derivePriceProvenance({ isMockData, isFromCache, lastUpdated }),
    [isMockData, isFromCache, lastUpdated],
  );
}
