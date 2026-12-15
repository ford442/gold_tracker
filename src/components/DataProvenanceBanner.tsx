import { useDataProvenance } from '@/hooks/useDataProvenance';
import { formatAsOf } from '@lib/dataProvenance';

/**
 * Loud, page-wide warning while any price is simulated. Cached snapshots are
 * already covered by `OfflineBanner`, so this only speaks up for mock data.
 */
export function DataProvenanceBanner() {
  const provenance = useDataProvenance();
  if (!provenance.isMock) return null;

  return (
    <div className="mock-data-banner" role="alert" data-testid="mock-data-banner">
      <span className="mock-data-banner-icon" aria-hidden="true">⚠️</span>
      <span className="mock-data-banner-text">
        <strong>SIMULATED DATA — NOT MARKET PRICES.</strong>{' '}
        Live feeds are unreachable, so the crypto values below are made-up demo numbers
        (generated {formatAsOf(provenance.asOf)}). Trade suggestions, arbitrage signals and
        alert rules are disabled until real quotes load.
      </span>
    </div>
  );
}
