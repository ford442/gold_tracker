import type { PriceData, GoldSpot, MetalSpot, NewsItem, SparklinePoint } from '@/types';
import {
  changesFromTimeframe,
  isPlausibleGoldUsdPerOz,
  parseGoldUsdPerOz,
  parseMetalUsdPerOz,
  sparklineFromTimeframe,
  timeframeDateRange,
  type MetalpriceRatesResponse,
  type MetalpriceTimeframeResponse,
} from './metalprice';
import { COINGECKO_MARKET_IDS } from './assets';
import { getCoinGeckoClient } from './coingeckoClient';
import { fetchMetalQuotes } from './metalsClient';
import { isPlausibleMetalPrice, type MetalQuoteSource, type MetalSymbol } from '@shared/metalsProxy';

const METALPRICE_BASE = 'https://api.metalpriceapi.com/v1';

interface CoinGeckoMarketCoin {
  id: string;
  symbol: string;
  name: string;
  current_price: number;
  price_change_percentage_24h?: number;
  price_change_percentage_7d_in_currency?: number;
  sparkline_in_7d?: { price?: number[] };
  total_volume?: number;
  market_cap?: number;
}

function parseCoinGeckoMarkets(raw: unknown): CoinGeckoMarketCoin[] {
  if (!Array.isArray(raw)) return [];
  return raw as CoinGeckoMarketCoin[];
}

/**
 * Reusable thin wrapper for CoinGecko /coins/{id}/market_chart.
 * Returns the raw [ts, price][] or [] on error (caller decides fallback).
 * Goes through `coingeckoClient` (proxy, concurrency cap, backoff on 429/5xx).
 * `apiKey` is optional: the client already knows the configured key, and only
 * uses it on the direct (non-proxy) path.
 * Prefer `getMarketChartSeries` from `marketCache` — this is its default fetcher.
 */
export async function fetchMarketChartSeries(
  cgId: string,
  days: string,
  interval: string,
  signal?: AbortSignal,
  apiKey?: string
): Promise<[number, number][]> {
  try {
    const json = await getCoinGeckoClient().getJson<{ prices?: [number, number][] }>(
      `/coins/${encodeURIComponent(cgId)}/market_chart`,
      { vs_currency: 'usd', days, interval },
      { signal, apiKey },
    );
    return json.prices ?? [];
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    return [];
  }
}

// Generate mock sparkline for fallback/testing
function mockSparkline(basePrice: number, points = 24): SparklinePoint[] {
  const now = Date.now();
  return Array.from({ length: points }, (_, i) => ({
    time: now - (points - i) * 3600000,
    price: basePrice * (1 + (Math.random() - 0.5) * 0.02),
  }));
}

export async function fetchCryptoPrices(apiKey?: string): Promise<Record<string, PriceData> & { __mock?: boolean }> {
  try {
    const data = parseCoinGeckoMarkets(
      await getCoinGeckoClient().getJson<unknown>(
        '/coins/markets',
        {
          vs_currency: 'usd',
          ids: COINGECKO_MARKET_IDS,
          sparkline: 'true',
          price_change_percentage: '24h,7d',
        },
        { apiKey },
      ),
    );

    const result: Record<string, PriceData> = {};
    const asOf = Date.now();
    for (const coin of data) {
      const sparkline: SparklinePoint[] = (coin.sparkline_in_7d?.price ?? []).map(
        (p: number, i: number) => ({
          time: Date.now() - (168 - i) * 3600000,
          price: p,
        })
      );
      result[coin.id] = {
        id: coin.id,
        symbol: coin.symbol.toUpperCase(),
        name: coin.name,
        price: coin.current_price,
        change24h: coin.price_change_percentage_24h ?? 0,
        change7d: coin.price_change_percentage_7d_in_currency ?? 0,
        sparkline: sparkline.length > 0 ? sparkline : mockSparkline(coin.current_price),
        volume24h: coin.total_volume,
        marketCap: coin.market_cap,
        asOf,
        source: 'coingecko',
      };
    }
    return result;
  } catch (err) {
    console.warn('CoinGecko fetch failed, using mock data:', err);
    const mock = getMockCryptoPrices();
    return Object.assign(mock, { __mock: true });
  }
}

async function fetchMetalpriceJson<T extends { success: boolean }>(
  path: string,
  apiKey: string,
): Promise<T | null> {
  try {
    const separator = path.includes('?') ? '&' : '?';
    const res = await fetch(`${METALPRICE_BASE}${path}${separator}api_key=${encodeURIComponent(apiKey)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as T;
    return data.success ? data : null;
  } catch {
    return null;
  }
}

const OTHER_METALS: Array<{ id: string; symbol: 'XAG' | 'XPT' | 'XPD'; name: string }> = [
  { id: 'silver', symbol: 'XAG', name: 'Silver' },
  { id: 'platinum', symbol: 'XPT', name: 'Platinum' },
  { id: 'palladium', symbol: 'XPD', name: 'Palladium' },
];

/** Real quotes observed this session, per symbol — the only "history" a keyless feed gives us. */
const observedSeries = new Map<MetalSymbol, SparklinePoint[]>();
const OBSERVED_MAX_POINTS = 7 * 24 * 60;

function observe(symbol: MetalSymbol, price: number, at: number): SparklinePoint[] {
  const series = observedSeries.get(symbol) ?? [];
  const last = series[series.length - 1];
  if (!last || last.time !== at) series.push({ time: at, price });
  if (series.length > OBSERVED_MAX_POINTS) series.splice(0, series.length - OBSERVED_MAX_POINTS);
  observedSeries.set(symbol, series);
  // Charts need two points; a single real observation renders as a flat line.
  return series.length > 1 ? [...series] : [{ time: at - 1, price }, { time: at, price }];
}

/** Test-only: forget observed quotes. */
export function resetObservedMetalSeries(): void {
  observedSeries.clear();
}

export interface SpotMetalsResult {
  gold: GoldSpot | null;
  others: MetalSpot[];
  /** Upstream that served the data, or null when no live source answered. */
  source: MetalQuoteSource | null;
}

/** MetalPrice API with a client key (dev only — the key ships in the bundle). Gives 7d history. */
async function fetchSpotGoldMetalprice(apiKey: string): Promise<GoldSpot | null> {
  const latest = await fetchMetalpriceJson<MetalpriceRatesResponse>('/latest?base=USD&currencies=XAU', apiKey);
  let pricePerOz = latest ? parseGoldUsdPerOz(latest.rates, latest.base) : null;
  if (pricePerOz === null || !isPlausibleGoldUsdPerOz(pricePerOz)) {
    const xauBase = await fetchMetalpriceJson<MetalpriceRatesResponse>('/latest?base=XAU&currencies=USD', apiKey);
    const alt = xauBase ? parseGoldUsdPerOz(xauBase.rates, xauBase.base) : null;
    pricePerOz = alt !== null && isPlausibleGoldUsdPerOz(alt) ? alt : null;
  }
  if (pricePerOz === null) return null;

  const { start, end } = timeframeDateRange(7);
  const history = await fetchMetalpriceJson<MetalpriceTimeframeResponse>(
    `/timeframe?base=USD&currencies=XAU&start_date=${start}&end_date=${end}`,
    apiKey,
  );
  const histSpark = history && Object.keys(history.rates).length > 0 ? sparklineFromTimeframe(history) : [];
  const changes = history ? changesFromTimeframe(history) : null;
  return {
    price: pricePerOz,
    change24h: changes?.change24h ?? 0,
    change7d: changes?.change7d ?? 0,
    changesAvailable: changes !== null,
    unit: 'USD/oz',
    sparkline: histSpark.length > 1 ? histSpark : observe('XAU', pricePerOz, Date.now()),
    isMock: false,
    source: 'metalpriceapi',
    asOf: Date.now(),
  };
}

async function fetchOtherMetalsMetalprice(apiKey: string): Promise<MetalSpot[]> {
  const data = await fetchMetalpriceJson<MetalpriceRatesResponse>(
    `/latest?base=USD&currencies=${OTHER_METALS.map((m) => m.symbol).join(',')}`,
    apiKey,
  );
  if (!data) return [];
  const now = Date.now();
  return OTHER_METALS.flatMap((m) => {
    const price = parseMetalUsdPerOz(data.rates, m.symbol, data.base);
    if (price === null || !isPlausibleMetalPrice(m.symbol, price)) return [];
    const spot: MetalSpot = {
      ...m, price, change24h: 0, change7d: 0, changesAvailable: false,
      unit: 'USD/oz', sparkline: observe(m.symbol, price, now), source: 'metalpriceapi', asOf: now,
    };
    return [spot];
  });
}

/**
 * Spot gold + silver/platinum/palladium from a real feed. Never returns mock
 * prices: a metal with no live quote is null/omitted and the UI shows it as
 * unavailable. Order: client MetalPrice key (dev) → metals-proxy → gold-api.com.
 */
export async function fetchSpotMetals(metalpriceApiKey?: string): Promise<SpotMetalsResult> {
  if (metalpriceApiKey) {
    try {
      const [gold, others] = await Promise.all([
        fetchSpotGoldMetalprice(metalpriceApiKey),
        fetchOtherMetalsMetalprice(metalpriceApiKey),
      ]);
      if (gold && others.length === OTHER_METALS.length) return { gold, others, source: 'metalpriceapi' };
    } catch (err) {
      console.warn('MetalPrice fetch failed, trying metals feed:', err);
    }
  }

  const { quotes, source } = await fetchMetalQuotes(['XAU', 'XAG', 'XPT', 'XPD']);
  const now = Date.now();
  const xau = quotes.XAU;
  const gold: GoldSpot | null = xau
    ? {
        price: xau.price, change24h: 0, change7d: 0, changesAvailable: false,
        unit: 'USD/oz', sparkline: observe('XAU', xau.price, now), isMock: false, source: source ?? undefined, asOf: now,
      }
    : null;
  const others = OTHER_METALS.flatMap((m) => {
    const q = quotes[m.symbol];
    if (!q) return [];
    const spot: MetalSpot = {
      ...m, price: q.price, change24h: 0, change7d: 0, changesAvailable: false,
      unit: 'USD/oz', sparkline: observe(m.symbol, q.price, now), source: source ?? undefined, asOf: now,
    };
    return [spot];
  });
  return { gold, others, source };
}

/** @deprecated Use fetchLiveNews from services/newsService */
export async function fetchGoldNews(): Promise<NewsItem[]> {
  return Promise.resolve(getMockNews());
}

// Mock data for development / API-key-free usage

export function getMockCryptoPrices(): Record<string, PriceData> {
  const base: Array<[string, string, string, number, number, number]> = [
    ['pax-gold', 'PAXG', 'PAX Gold', 3280.5, -0.12, 2.4],
    ['tether-gold', 'XAUT', 'Tether Gold', 3284.2, 0.08, 2.1],
    ['bitcoin', 'BTC', 'Bitcoin', 97450.0, -1.8, 5.6],
    ['ethereum', 'ETH', 'Ethereum', 3850.0, -2.1, 3.2],
    ['bitcoin-cash', 'BCH', 'Bitcoin Cash', 504.0, 0.5, 1.2],
  ];
  const asOf = Date.now();
  return Object.fromEntries(
    base.map(([id, symbol, name, price, c24, c7]) => [
      id,
      {
        id,
        symbol,
        name,
        price,
        change24h: c24,
        change7d: c7,
        sparkline: mockSparkline(price),
        volume24h: price * 10000,
        marketCap: price * 1000000,
        asOf,
        source: 'mock',
      } as PriceData,
    ])
  );
}

export function getMockNews(): NewsItem[] {
  return [
    {
      id: 'n1',
      title: 'Gold rallies as Fed signals rate cut pause amid inflation concerns',
      url: 'https://www.kitco.com',
      source: 'Kitco',
      publishedAt: new Date().toISOString(),
      snippet: 'Gold prices surged past $3,290/oz as the Federal Reserve signaled a cautious approach to rate cuts...',
    },
    {
      id: 'n2',
      title: 'PAXG vs XAUT: Arbitrage opportunity widens to 0.8% on Coinbase',
      url: 'https://www.kitco.com',
      source: 'Kitco',
      publishedAt: new Date(Date.now() - 3600000).toISOString(),
      snippet: 'Traders have spotted a growing spread between PAXG and XAUT on major exchanges...',
    },
    {
      id: 'n3',
      title: 'China increases gold reserves for third consecutive month amid tariff uncertainty',
      url: 'https://www.kitco.com',
      source: 'Kitco',
      publishedAt: new Date(Date.now() - 7200000).toISOString(),
      snippet: "China's central bank added to its gold reserves again as trade tensions with the US persist...",
    },
    {
      id: 'n4',
      title: 'Bitcoin correlation with gold reaches 6-month high during Fed uncertainty',
      url: 'https://www.kitco.com',
      source: 'Kitco',
      publishedAt: new Date(Date.now() - 10800000).toISOString(),
      snippet: 'The 30-day rolling correlation between BTC and gold has hit 0.68, the highest since August...',
    },
    {
      id: 'n5',
      title: 'Dollar weakens on tariff news, gold benefits as safe-haven demand rises',
      url: 'https://www.kitco.com',
      source: 'Kitco',
      publishedAt: new Date(Date.now() - 14400000).toISOString(),
      snippet: 'The US dollar index fell 0.4% after new tariff announcements spooked currency markets...',
    },
  ];
}
