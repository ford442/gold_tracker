/**
 * Pure core for spot precious-metal quotes (XAU/XAG/XPT/XPD), shared by the
 * browser client (`src/lib/metalsClient.ts`) and the `metals-proxy` Edge
 * Function. No I/O here: parsing, validation, plausibility, caching.
 *
 * Upstreams:
 *  - gold-api.com (`GET https://api.gold-api.com/price/{SYMBOL}`) — keyless, CORS-enabled.
 *  - metalpriceapi.com (`/v1/latest?base=USD&currencies=…`) — when a key is configured.
 */

export const METAL_SYMBOLS = ['XAU', 'XAG', 'XPT', 'XPD'] as const;
export type MetalSymbol = (typeof METAL_SYMBOLS)[number];

export type MetalQuoteSource = 'gold-api' | 'metalpriceapi';

export interface MetalQuote {
  symbol: MetalSymbol;
  /** USD per troy ounce. */
  price: number;
  /** ISO time the upstream says the quote was produced. */
  updatedAt: string;
}

export interface MetalQuotesResponse {
  source: MetalQuoteSource;
  fetchedAt: string;
  quotes: Partial<Record<MetalSymbol, MetalQuote>>;
}

export const GOLD_API_BASE = 'https://api.gold-api.com';
export const METALPRICE_API_BASE = 'https://api.metalpriceapi.com/v1';

/** Wide sanity bands (USD/oz). Reject anything outside: unit bugs, bad upstreams. */
export const PLAUSIBLE_USD_PER_OZ: Record<MetalSymbol, [number, number]> = {
  XAU: [500, 50_000],
  XAG: [2, 1_000],
  XPT: [100, 20_000],
  XPD: [100, 20_000],
};

export function isMetalSymbol(s: string): s is MetalSymbol {
  return (METAL_SYMBOLS as readonly string[]).includes(s);
}

export function isPlausibleMetalPrice(symbol: MetalSymbol, price: number): boolean {
  const [lo, hi] = PLAUSIBLE_USD_PER_OZ[symbol];
  return Number.isFinite(price) && price >= lo && price <= hi;
}

/** Parse `?symbols=XAU,XAG` → validated, de-duped, canonical order. Empty/absent → all. Unknown → null. */
export function parseSymbolsParam(param: string | null | undefined): MetalSymbol[] | null {
  if (!param || !param.trim()) return [...METAL_SYMBOLS];
  const wanted = new Set<string>();
  for (const raw of param.split(',')) {
    const s = raw.trim().toUpperCase();
    if (!s) continue;
    if (!isMetalSymbol(s)) return null;
    wanted.add(s);
  }
  if (wanted.size === 0) return [...METAL_SYMBOLS];
  return METAL_SYMBOLS.filter((s) => wanted.has(s));
}

export function goldApiPriceUrl(symbol: MetalSymbol): string {
  return `${GOLD_API_BASE}/price/${symbol}`;
}

/** Parse a gold-api.com `/price/{symbol}` body. */
export function parseGoldApiQuote(raw: unknown, symbol: MetalSymbol, now: Date = new Date()): MetalQuote | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as { price?: unknown; symbol?: unknown; currency?: unknown; updatedAt?: unknown };
  if (typeof body.symbol === 'string' && body.symbol.toUpperCase() !== symbol) return null;
  if (typeof body.currency === 'string' && body.currency.toUpperCase() !== 'USD') return null;
  const price = typeof body.price === 'number' ? body.price : Number(body.price);
  if (!isPlausibleMetalPrice(symbol, price)) return null;
  const updatedAt = typeof body.updatedAt === 'string' && !Number.isNaN(Date.parse(body.updatedAt))
    ? new Date(body.updatedAt).toISOString()
    : now.toISOString();
  return { symbol, price, updatedAt };
}

export function metalpriceLatestUrl(symbols: MetalSymbol[], apiKey: string): string {
  return `${METALPRICE_API_BASE}/latest?base=USD&currencies=${symbols.join(',')}&api_key=${encodeURIComponent(apiKey)}`;
}

/**
 * Parse a metalpriceapi `/latest?base=USD` body. Prefers the explicit
 * `USD{SYM}` (USD per oz) key; otherwise inverts `{SYM}` (oz per USD).
 */
export function parseMetalpriceLatest(raw: unknown, symbols: MetalSymbol[], now: Date = new Date()): Partial<Record<MetalSymbol, MetalQuote>> {
  const out: Partial<Record<MetalSymbol, MetalQuote>> = {};
  if (!raw || typeof raw !== 'object') return out;
  const body = raw as { success?: unknown; rates?: Record<string, unknown>; timestamp?: unknown };
  if (body.success === false || !body.rates) return out;
  const updatedAt = typeof body.timestamp === 'number'
    ? new Date(body.timestamp * 1000).toISOString()
    : now.toISOString();
  for (const s of symbols) {
    const direct = Number(body.rates[`USD${s}`]);
    const inverse = Number(body.rates[s]);
    const price = Number.isFinite(direct) && direct > 0 ? direct : inverse > 0 ? 1 / inverse : NaN;
    if (isPlausibleMetalPrice(s, price)) out[s] = { symbol: s, price, updatedAt };
  }
  return out;
}

export function hasAllQuotes(res: Pick<MetalQuotesResponse, 'quotes'>, symbols: MetalSymbol[]): boolean {
  return symbols.every((s) => res.quotes[s] !== undefined);
}

/** Tiny TTL cache keyed by symbol list; keeps last-good for stale-on-error. */
export function createMetalsCache(ttlMs = 60_000, clock: () => number = () => Date.now()) {
  const entries = new Map<string, { at: number; value: MetalQuotesResponse }>();
  const key = (symbols: MetalSymbol[]) => symbols.join(',');
  return {
    getFresh(symbols: MetalSymbol[]): MetalQuotesResponse | null {
      const e = entries.get(key(symbols));
      return e && clock() - e.at < ttlMs ? e.value : null;
    },
    getStale(symbols: MetalSymbol[]): MetalQuotesResponse | null {
      return entries.get(key(symbols))?.value ?? null;
    },
    set(symbols: MetalSymbol[], value: MetalQuotesResponse): void {
      entries.set(key(symbols), { at: clock(), value });
    },
  };
}
