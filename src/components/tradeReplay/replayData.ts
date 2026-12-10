import type { ChartRange, SparklinePoint } from '@/types';
import type { ChartDataPoint } from './types';

export function generateReplayData(
  sparkline: SparklinePoint[],
): { data: ChartDataPoint[]; trades: ChartDataPoint[] } {
  if (!sparkline || sparkline.length < 2) return { data: [], trades: [] };

  const pts = sparkline;

  const data: ChartDataPoint[] = pts.map((p, i) => {
    return {
      time: p.time,
      price: Math.round(p.price * 100) / 100,
      benchmark: Math.round(p.price * (1 + Math.sin(i * 0.3) * 0.002) * 100) / 100,
    };
  });

  const trades: ChartDataPoint[] = [];
  if (data.length >= 4) {
    const buyIdx = Math.floor(data.length * 0.2);
    const sellIdx = Math.floor(data.length * 0.75);
    data[buyIdx].event = 'buy';
    data[buyIdx].eventPrice = data[buyIdx].price;
    data[buyIdx].eventNote = 'Entry: market dip signal';
    data[sellIdx].event = 'sell';
    data[sellIdx].eventPrice = data[sellIdx].price;
    data[sellIdx].eventNote = 'Exit: target reached';
    trades.push(data[buyIdx], data[sellIdx]);
  }

  return { data, trades };
}

export function formatReplayTime(time: number | string, range: ChartRange): string {
  if (typeof time === 'string') return time;
  const date = new Date(time);
  if (range === '1D') return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (range === '1W' || range === 'SINCE_TRADE') {
    return date.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function addProjections(data: ChartDataPoint[]): ChartDataPoint[] {
  if (data.length < 2) return data;
  const last = data[data.length - 1];
  const prevPrice = data[data.length - 2].price;
  const trend = last.price - prevPrice;
  const result = [...data];

  for (let i = 1; i <= 5; i++) {
    const base = Math.round((last.price + trend * i) * 100) / 100;
    result.push({
      time: `+${i}d`,
      price: NaN,
      forecastBase: base,
      forecastLow: Math.round((base - Math.abs(trend) * i * 0.5) * 100) / 100,
      forecastHigh: Math.round((base + Math.abs(trend) * i * 0.5) * 100) / 100,
    });
  }
  return result;
}

export function computeReplayStats(data: ChartDataPoint[], trades: ChartDataPoint[], currentPrice?: number) {
  const entry = trades.find((t) => t.event === 'buy')?.price ?? data[0]?.price ?? 0;
  const lastPrice = currentPrice != null && Number.isFinite(currentPrice) && currentPrice > 0
    ? currentPrice
    : data[data.length - 1]?.price ?? entry;
  const pnl = lastPrice - entry;
  const pnlPct = entry > 0 ? (pnl / entry) * 100 : 0;
  const allPrices = data.map((d) => d.price).filter(Boolean);

  let runningPeak = entry;
  let worstDD = 0;
  for (const p of allPrices) {
    if (p > runningPeak) runningPeak = p;
    const dd = runningPeak > 0 ? ((p - runningPeak) / runningPeak) * 100 : 0;
    if (dd < worstDD) worstDD = dd;
  }
  const maxPrice = allPrices.length ? Math.max(...allPrices) : 0;

  return {
    entryPrice: entry,
    stats: {
      sinceEntry: pnlPct,
      maxDD: worstDD,
      current: lastPrice,
      high: maxPrice,
    },
  };
}
