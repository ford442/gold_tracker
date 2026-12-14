import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import {
  createMetalsCache,
  goldApiPriceUrl,
  hasAllQuotes,
  metalpriceLatestUrl,
  parseGoldApiQuote,
  parseMetalpriceLatest,
  parseSymbolsParam,
  type MetalQuote,
  type MetalQuotesResponse,
  type MetalSymbol,
} from '../_shared/metalsProxy.ts'

/**
 * Spot precious metals (XAU/XAG/XPT/XPD) in USD/oz:
 *   GET …/metals-proxy?symbols=XAU,XAG,XPT,XPD
 *
 * Uses MetalPrice API when the `METALPRICE_API_KEY` secret is set (key stays
 * server-side), otherwise the keyless gold-api.com feed. 60s TTL cache with
 * stale-on-error. Pure parsing/validation lives in `shared/metalsProxy.ts`.
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Access-Control-Expose-Headers': 'x-gt-cache, x-gt-proxy',
}

const UPSTREAM_TIMEOUT_MS = 8_000
const cache = createMetalsCache(60_000)

async function getJson(url: string): Promise<unknown> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS)
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

async function fromGoldApi(symbols: MetalSymbol[]): Promise<MetalQuotesResponse> {
  const quotes: Partial<Record<MetalSymbol, MetalQuote>> = {}
  await Promise.all(symbols.map(async (s) => {
    const q = parseGoldApiQuote(await getJson(goldApiPriceUrl(s)), s)
    if (q) quotes[s] = q
  }))
  return { source: 'gold-api', fetchedAt: new Date().toISOString(), quotes }
}

async function fromMetalprice(symbols: MetalSymbol[], apiKey: string): Promise<MetalQuotesResponse> {
  const quotes = parseMetalpriceLatest(await getJson(metalpriceLatestUrl(symbols, apiKey)), symbols)
  return { source: 'metalpriceapi', fetchedAt: new Date().toISOString(), quotes }
}

function json(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-GT-Proxy': '1', ...extra },
  })
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders })
  if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405)

  const symbols = parseSymbolsParam(new URL(req.url).searchParams.get('symbols'))
  if (!symbols) return json({ error: 'Unsupported symbol' }, 400)

  const fresh = cache.getFresh(symbols)
  if (fresh) return json(fresh, 200, { 'X-GT-Cache': 'hit', 'Cache-Control': 'public, max-age=60' })

  const apiKey = Deno.env.get('METALPRICE_API_KEY')
  let result = apiKey ? await fromMetalprice(symbols, apiKey) : null
  if (!result || !hasAllQuotes(result, symbols)) {
    const fallback = await fromGoldApi(symbols)
    result = result
      ? { ...fallback, quotes: { ...fallback.quotes, ...result.quotes }, source: result.source }
      : fallback
  }

  if (Object.keys(result.quotes).length > 0) {
    cache.set(symbols, result)
    return json(result, 200, { 'X-GT-Cache': 'miss', 'Cache-Control': 'public, max-age=60' })
  }

  const stale = cache.getStale(symbols)
  if (stale) return json(stale, 200, { 'X-GT-Cache': 'stale' })
  return json({ error: 'Upstream metals feeds unavailable' }, 502)
})
