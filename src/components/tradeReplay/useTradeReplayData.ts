/* eslint-disable react-hooks/set-state-in-effect */
import { useState, useMemo, useRef, useEffect } from 'react';
import { usePriceStore } from '@/store/priceStore';
import { getMarketChartSeries } from '@lib/marketCache';
import type { ChartRange, ScenarioMode, SparklinePoint } from '@/types';
import { RANGE_PARAMS } from './constants';
import { addProjections, computeReplayStats, generateReplayData } from './replayData';

export function useTradeReplayData(
  selectedAssetId: string,
  range: ChartRange,
  scenario: ScenarioMode,
) {
  const { prices } = usePriceStore();
  const [historicalData, setHistoricalData] = useState<SparklinePoint[] | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const { days, interval } = RANGE_PARAMS[range];

    setIsLoadingHistory(true);
    setHistoricalData(null);

    getMarketChartSeries(selectedAssetId, days, interval, { signal: controller.signal })
      .then((series) => {
        const pts: SparklinePoint[] = series.map(([time, price]) => ({ time, price }));
        setHistoricalData(pts.length ? pts : null);
        setIsLoadingHistory(false);
      })
      .catch((err) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setIsLoadingHistory(false);
      });

    return () => controller.abort();
  }, [selectedAssetId, range]);

  const localSparkline = useMemo(
    () => prices[selectedAssetId]?.sparkline ?? [],
    [prices, selectedAssetId],
  );

  const sparkline = historicalData ?? localSparkline;

  const { chartData, trades, entryPrice, stats } = useMemo(() => {
    const { data, trades } = generateReplayData(sparkline);

    const withForecast = scenario !== 'realized' ? addProjections(data) : data;
    const displayData =
      scenario === 'forecast'
        ? withForecast.filter((d) => d.forecastBase !== undefined || d.event)
        : withForecast;

    const { entryPrice, stats } = computeReplayStats(data, trades, prices[selectedAssetId]?.price);

    return {
      chartData: displayData,
      trades,
      entryPrice,
      stats,
    };
  }, [sparkline, scenario, prices, selectedAssetId]);

  return {
    sparkline,
    chartData,
    trades,
    entryPrice,
    stats,
    hasCurrentPrice: Number.isFinite(prices[selectedAssetId]?.price) && prices[selectedAssetId]?.price > 0,
    isLoadingHistory,
  };
}

export function useContainerWidth() {
  const containerRef = useRef<HTMLElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) setContainerWidth(entry.contentRect.width);
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return { containerRef, containerWidth, isMobile: containerWidth > 0 && containerWidth < 640 };
}
