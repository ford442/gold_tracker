import { useMemo } from 'react';
import { usePriceStore } from '@/store/priceStore';
import { alignedCorrelation, CORRELATION_WINDOWS } from '@lib/correlation';
import type { CorrelationMatrix, CorrelationPeriod, SparklinePoint } from '@/types';

import { CORRELATION_ASSET_IDS, correlationLabel } from '@lib/assets';

// NOTE: These are short-term/tactical windows on live sparklines, matched by timestamp
// (lib/correlation.ts). Pairs without enough time-matched points come back null.
// For true 90d/1y/MAX structural correlations, Gold Fidelity Scores (PAXG/XAUT vs spot vs BTC/ETH),
// rolling divergence history, and vol/drawdown regime lens, use the "Fidelity & Regimes" tab
// inside Advanced Gold Comparison Tools (powered by full market_chart + pure lib/regime.ts).

export function useCorrelations(period: CorrelationPeriod): CorrelationMatrix {
  const { prices, goldSpot } = usePriceStore();

  return useMemo(() => {
    const win = CORRELATION_WINDOWS[period];

    const seriesMap: Record<string, SparklinePoint[]> = {
      gold: goldSpot?.sparkline ?? [],
      'pax-gold': prices['pax-gold']?.sparkline ?? [],
      'tether-gold': prices['tether-gold']?.sparkline ?? [],
      bitcoin: prices['bitcoin']?.sparkline ?? [],
      ethereum: prices['ethereum']?.sparkline ?? [],
    };

    const cells = CORRELATION_ASSET_IDS.map((a) =>
      CORRELATION_ASSET_IDS.map((b) =>
        a === b ? { value: 1, overlap: 0 } : alignedCorrelation(seriesMap[a], seriesMap[b], win),
      ),
    );

    return {
      period,
      assets: CORRELATION_ASSET_IDS.map(correlationLabel),
      matrix: cells.map((row) => row.map((c) => c.value)),
      overlap: cells.map((row) => row.map((c) => c.overlap)),
    };
  }, [prices, goldSpot, period]);
}
