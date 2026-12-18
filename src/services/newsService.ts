import { supabase, isSupabaseConfigured } from '@lib/supabase';
import { recordObservabilityEvent } from '@lib/observability';
import type { NewsItem } from '@/types';

export interface FetchNewsResponse {
  items: NewsItem[];
  fetchedAt: string;
  sources: string[];
  cached: boolean;
  error?: string;
}

export interface FetchNewsResult {
  items: NewsItem[];
  fetchedAt: string;
  sources: string[];
  /** False when no live feed answered: items is then empty, never invented headlines. */
  isLive: boolean;
  /** Why there is no live news (shown in the feed's empty state). */
  unavailableReason?: string;
  cached?: boolean;
}

/**
 * No live feed. We used to return canned headlines credited to Kitco (with a stale
 * gold price in them); a news panel must not invent news, so it shows nothing.
 */
function unavailableResult(reason: string): FetchNewsResult {
  return {
    items: [],
    fetchedAt: new Date().toISOString(),
    sources: [],
    isLive: false,
    unavailableReason: reason,
  };
}

function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

export async function fetchLiveNews(): Promise<FetchNewsResult> {
  if (!isSupabaseConfigured) {
    return unavailableResult('No news backend is configured for this deployment.');
  }
  if (!isOnline()) {
    return unavailableResult('You are offline.');
  }

  const start = performance.now();
  try {
    const { data, error } = await supabase.functions.invoke<FetchNewsResponse>('fetch-news');
    const latencyMs = performance.now() - start;

    if (error || !data?.items?.length) {
      recordObservabilityEvent({
        kind: 'edge_invoke',
        severity: 'warn',
        ok: false,
        source: 'edge:fetch-news',
        action: 'fetch_news',
        latencyMs,
        detail: `fetch-news Edge Function returned error or empty (${error?.message ?? 'no items'}); no news shown`,
      });
      return unavailableResult('The news service returned no articles.');
    }

    recordObservabilityEvent({
      kind: 'edge_invoke',
      severity: 'info',
      ok: true,
      source: 'edge:fetch-news',
      action: 'fetch_news',
      latencyMs,
      detail: `fetch-news: received ${data.items.length} items from ${data.sources.join(', ')} (${data.cached ? 'cached' : 'live'})`,
      meta: { count: data.items.length, cached: data.cached },
    });

    return {
      items: data.items,
      fetchedAt: data.fetchedAt,
      sources: data.sources,
      isLive: true,
      cached: data.cached,
    };
  } catch (err) {
    const latencyMs = performance.now() - start;
    recordObservabilityEvent({
      kind: 'edge_invoke',
      severity: 'warn',
      ok: false,
      source: 'edge:fetch-news',
      action: 'fetch_news',
      latencyMs,
      detail: `fetch-news failed: ${err instanceof Error ? err.message : 'Network error'}; no news shown`,
    });
    return unavailableResult('The news service could not be reached.');
  }
}
