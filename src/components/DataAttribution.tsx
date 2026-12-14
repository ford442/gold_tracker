import { usePriceStore } from '@/store/priceStore';
import { useDataSourcesStore } from '@/store/dataSourcesStore';

const METALS_LABEL: Record<string, string> = {
  'gold-api': 'gold-api.com',
  metalpriceapi: 'MetalPrice API',
};

/** Footer credits: only names upstreams the page actually fetched from this session. */
export function DataAttribution() {
  const isMockData = usePriceStore((s) => s.isMockData);
  const hasCrypto = usePriceStore((s) => Object.keys(s.prices).length > 0);
  const metalsSource = usePriceStore((s) => s.metalsSource);
  const newsSources = useDataSourcesStore((s) => s.newsSources);

  const parts: string[] = [];
  if (hasCrypto) parts.push(isMockData ? 'Crypto: demo data (CoinGecko unavailable)' : 'CoinGecko');
  if (metalsSource) parts.push(`Metals: ${METALS_LABEL[metalsSource] ?? metalsSource}`);
  if (newsSources.length > 0) parts.push(`News: ${newsSources.join(', ')}`);

  return <>Data: {parts.length > 0 ? parts.join(' · ') : 'loading…'} · Auto-refresh every 60s</>;
}
