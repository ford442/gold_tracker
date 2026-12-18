import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchLiveNews, type FetchNewsResult } from '@/services/newsService';
import type { NewsItem } from '@/types';
import { useDataSourcesStore } from '@/store/dataSourcesStore';

const NEWS_INTERVAL = 300000; // 5 min

export function useNews() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [lastFetched, setLastFetched] = useState<string | null>(null);
  const [sources, setSources] = useState<string[]>([]);
  const [isLive, setIsLive] = useState(false);
  const [unavailableReason, setUnavailableReason] = useState<string | null>(null);
  const [cached, setCached] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastLiveRef = useRef<FetchNewsResult | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    try {
      const result = await fetchLiveNews();

      if (result.isLive) {
        lastLiveRef.current = result;
        useDataSourcesStore.getState().setNewsSources(result.sources);
      } else if (lastLiveRef.current) {
        // Keep showing the last real articles (marked cached) rather than blanking out.
        setNews(lastLiveRef.current.items);
        setLastFetched(lastLiveRef.current.fetchedAt);
        setSources(lastLiveRef.current.sources);
        setIsLive(true);
        setUnavailableReason(null);
        setCached(true);
        return;
      }

      setNews(result.items);
      setLastFetched(result.isLive ? result.fetchedAt : null);
      setSources(result.sources);
      setIsLive(result.isLive);
      setUnavailableReason(result.unavailableReason ?? null);
      setCached(result.cached ?? false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetch();
    timerRef.current = setInterval(() => void fetch(), NEWS_INTERVAL);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [fetch]);

  return { news, loading, refetch: fetch, lastFetched, sources, isLive, unavailableReason, cached };
}
