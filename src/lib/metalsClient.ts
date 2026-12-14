/**
 * Single choke point for spot precious-metal quotes (XAU/XAG/XPT/XPD).
 *
 * Route order:
 *  1. `metals-proxy` Edge Function when Supabase is configured (or
 *     `VITE_METALS_PROXY_URL`; `direct` bypasses the proxy).
 *  2. Direct gold-api.com (keyless, CORS-enabled) when there is no proxy, or
 *     the proxy is unreachable / returns nothing usable.
 *
 * Never fabricates a price: missing symbols are simply absent from `quotes`.
 * Pure with injectable fetch for tests.
 */
import {
  goldApiPriceUrl,
  hasAllQuotes,
  isMetalSymbol,
  isPlausibleMetalPrice,
  parseGoldApiQuote,
  type MetalQuote,
  type MetalQuoteSource,
  type MetalQuotesResponse,
  type MetalSymbol,
} from '@shared/metalsProxy';

export const METALS_PROXY_FUNCTION = 'metals-proxy';

export interface MetalsEnv {
  VITE_METALS_PROXY_URL?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

export interface MetalsClientConfig {
  proxyUrl?: string;
  proxyHeaders?: Record<string, string>;
}

export interface MetalsFetchResult {
  quotes: Partial<Record<MetalSymbol, MetalQuote>>;
  /** Upstream that actually served the quotes; null when nothing was fetched. */
  source: MetalQuoteSource | null;
  via: 'proxy' | 'direct' | null;
}

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export function resolveMetalsConfig(env: MetalsEnv): MetalsClientConfig {
  const explicit = env.VITE_METALS_PROXY_URL?.trim();
  const supabaseUrl = env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim();
  const supabaseHeaders = anonKey ? { Authorization: `Bearer ${anonKey}`, apikey: anonKey } : undefined;

  if (explicit?.toLowerCase() === 'direct') return {};
  if (explicit) {
    const proxyUrl = explicit.replace(/\/+$/, '');
    const onSupabase = Boolean(supabaseUrl) && proxyUrl.startsWith(`${supabaseUrl}/`);
    return { proxyUrl, proxyHeaders: onSupabase ? supabaseHeaders : undefined };
  }
  if (supabaseUrl && anonKey) {
    return { proxyUrl: `${supabaseUrl}/functions/v1/${METALS_PROXY_FUNCTION}`, proxyHeaders: supabaseHeaders };
  }
  return {};
}

function sanitizeProxyBody(raw: unknown): MetalsFetchResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Partial<MetalQuotesResponse>;
  if (body.source !== 'gold-api' && body.source !== 'metalpriceapi') return null;
  const quotes: Partial<Record<MetalSymbol, MetalQuote>> = {};
  for (const [sym, q] of Object.entries(body.quotes ?? {})) {
    if (!isMetalSymbol(sym) || !q || typeof q.price !== 'number') continue;
    if (!isPlausibleMetalPrice(sym, q.price)) continue;
    quotes[sym] = { symbol: sym, price: q.price, updatedAt: String(q.updatedAt ?? new Date().toISOString()) };
  }
  return { quotes, source: body.source, via: 'proxy' };
}

async function fetchJson(fetcher: Fetcher, url: string, init?: RequestInit): Promise<unknown> {
  try {
    const res = await fetcher(url, init);
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    return null;
  }
}

export async function fetchMetalQuotes(
  symbols: MetalSymbol[],
  opts: { config?: MetalsClientConfig; fetcher?: Fetcher; signal?: AbortSignal } = {},
): Promise<MetalsFetchResult> {
  const config = opts.config ?? resolveMetalsConfig(import.meta.env as MetalsEnv);
  const fetcher: Fetcher = opts.fetcher ?? ((u, i) => fetch(u, i));
  const signal = opts.signal;

  let proxied: MetalsFetchResult | null = null;
  if (config.proxyUrl) {
    const url = `${config.proxyUrl}?symbols=${symbols.join(',')}`;
    proxied = sanitizeProxyBody(await fetchJson(fetcher, url, { headers: config.proxyHeaders, signal }));
    if (proxied && hasAllQuotes(proxied, symbols)) return proxied;
  }

  const missing = symbols.filter((s) => !proxied?.quotes[s]);
  const direct: Partial<Record<MetalSymbol, MetalQuote>> = {};
  await Promise.all(missing.map(async (s) => {
    const q = parseGoldApiQuote(await fetchJson(fetcher, goldApiPriceUrl(s), { signal }), s);
    if (q) direct[s] = q;
  }));

  if (proxied && Object.keys(proxied.quotes).length > 0) {
    return { ...proxied, quotes: { ...direct, ...proxied.quotes } };
  }
  if (Object.keys(direct).length > 0) return { quotes: direct, source: 'gold-api', via: 'direct' };
  return { quotes: {}, source: null, via: null };
}
