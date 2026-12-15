import type { DataTrust } from '@lib/dataProvenance';
import { derivePriceProvenance, formatAsOf, priceStamp } from '@lib/dataProvenance';
import { useDataProvenance } from '@/hooks/useDataProvenance';

interface Props {
  item: { asOf?: number; source?: string; isMock?: boolean };
  /**
   * 'crypto' (default) follows the store-wide trust. 'spot' metals are fetched
   * separately, so simulated crypto doesn't make a real spot quote simulated —
   * only the quote's own mock flag or a saved snapshot does.
   */
  kind?: 'crypto' | 'spot';
}

const TONE: Record<DataTrust, string> = {
  live: 'var(--color-muted)',
  cached: 'var(--color-gold)',
  mock: 'var(--color-red)',
};

/** "as of 14:03:22 · CoinGecko" — every displayed price says when and from where. */
export function PriceStamp({ item, kind = 'crypto' }: Props) {
  const store = useDataProvenance();
  const provenance =
    kind === 'spot'
      ? derivePriceProvenance({
          isMockData: item.isMock === true,
          isFromCache: store.isCached,
          lastUpdated: store.asOf,
        })
      : store;
  const { asOf, label } = priceStamp(item, provenance);
  return (
    <div
      className="price-stamp"
      style={{
        fontSize: 'var(--font-xxs)',
        color: TONE[provenance.trust],
        fontVariantNumeric: 'tabular-nums',
        fontWeight: provenance.trust === 'live' ? 500 : 700,
        position: 'relative',
        zIndex: 2,
      }}
    >
      as of {formatAsOf(asOf)} · {label}
    </div>
  );
}
