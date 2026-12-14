import { describe, expect, it } from 'vitest';
import { fetchMetalQuotes, resolveMetalsConfig } from './metalsClient';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const goldApi: Record<string, number> = { XAU: 4112.8, XAG: 60.0, XPT: 1600, XPD: 1400 };

function goldApiFetcher(calls: string[]) {
  return (url: string) => {
    calls.push(url);
    const m = /\/price\/(X[A-Z]{2})$/.exec(url);
    if (m) return Promise.resolve(jsonResponse({ symbol: m[1], currency: 'USD', price: goldApi[m[1]], updatedAt: '2026-10-07T10:44:00Z' }));
    return Promise.reject(new TypeError('Failed to fetch'));
  };
}

describe('resolveMetalsConfig', () => {
  it('uses the Supabase metals-proxy when configured', () => {
    const c = resolveMetalsConfig({ VITE_SUPABASE_URL: 'https://x.supabase.co/', VITE_SUPABASE_ANON_KEY: 'anon' });
    expect(c.proxyUrl).toBe('https://x.supabase.co/functions/v1/metals-proxy');
    expect(c.proxyHeaders?.apikey).toBe('anon');
  });
  it('honours direct override and explicit URLs (no anon key off-origin)', () => {
    expect(resolveMetalsConfig({ VITE_METALS_PROXY_URL: 'direct', VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'a' })).toEqual({});
    const c = resolveMetalsConfig({ VITE_METALS_PROXY_URL: 'https://other.example/metals', VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'a' });
    expect(c).toEqual({ proxyUrl: 'https://other.example/metals', proxyHeaders: undefined });
  });
  it('has no proxy without Supabase', () => {
    expect(resolveMetalsConfig({})).toEqual({});
  });
});

describe('fetchMetalQuotes', () => {
  it('goes direct to gold-api without a proxy', async () => {
    const calls: string[] = [];
    const r = await fetchMetalQuotes(['XAU', 'XAG'], { config: {}, fetcher: goldApiFetcher(calls) });
    expect(r.source).toBe('gold-api');
    expect(r.via).toBe('direct');
    expect(r.quotes.XAU?.price).toBe(4112.8);
    expect(r.quotes.XAG?.price).toBe(60);
    expect(calls).toHaveLength(2);
  });

  it('uses the proxy response when complete', async () => {
    const calls: string[] = [];
    const fetcher = (url: string) => {
      calls.push(url);
      return Promise.resolve(jsonResponse({
        source: 'metalpriceapi',
        fetchedAt: 'x',
        quotes: { XAU: { symbol: 'XAU', price: 4100, updatedAt: 't' } },
      }));
    };
    const r = await fetchMetalQuotes(['XAU'], { config: { proxyUrl: 'https://p/metals-proxy' }, fetcher });
    expect(r).toMatchObject({ source: 'metalpriceapi', via: 'proxy' });
    expect(r.quotes.XAU?.price).toBe(4100);
    expect(calls).toEqual(['https://p/metals-proxy?symbols=XAU']);
  });

  it('falls back to direct when the proxy is unreachable', async () => {
    const calls: string[] = [];
    const r = await fetchMetalQuotes(['XAU'], { config: { proxyUrl: 'https://p/metals-proxy' }, fetcher: goldApiFetcher(calls) });
    expect(r.via).toBe('direct');
    expect(r.quotes.XAU?.price).toBe(4112.8);
  });

  it('rejects implausible proxy prices and returns nothing (no fabricated values) when all fail', async () => {
    const fetcher = (url: string) => url.includes('metals-proxy')
      ? Promise.resolve(jsonResponse({ source: 'gold-api', quotes: { XAU: { price: 0.0003 } } }))
      : Promise.resolve(jsonResponse({ error: 'down' }, 503));
    const r = await fetchMetalQuotes(['XAU'], { config: { proxyUrl: 'https://p/metals-proxy' }, fetcher });
    expect(r).toEqual({ quotes: {}, source: null, via: null });
  });
});
