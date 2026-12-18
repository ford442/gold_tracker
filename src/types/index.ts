export interface SparklinePoint {
  time: number;
  price: number;
}

export interface PriceData {
  id: string;
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  change7d: number;
  sparkline: SparklinePoint[];
  volume24h?: number;
  marketCap?: number;
  /** When this price was observed (ms epoch). Absent on legacy snapshots. */
  asOf?: number;
  /** Upstream tag: 'coingecko' | 'coinbase' | 'kraken' | 'mock'. Absent on legacy snapshots. */
  source?: string;
}

export interface GoldSpot {
  price: number;
  change24h: number;
  change7d: number;
  unit: string; // e.g. "USD/oz"
  sparkline: SparklinePoint[];
  /** True when price/sparkline are simulated (no live Metalprice feed). */
  isMock?: boolean;
  /** Upstream that served this quote (e.g. 'gold-api', 'metalpriceapi'). */
  source?: string;
  /** When this quote was fetched (ms epoch). */
  asOf?: number;
  /** False when the feed gives no history, so change24h/change7d are not known. */
  changesAvailable?: boolean;
}

export interface MetalSpot {
  id: string;          // e.g. "silver", "platinum", "palladium"
  symbol: string;      // e.g. "XAG", "XPT", "XPD"
  name: string;        // e.g. "Silver"
  price: number;       // USD per troy ounce
  change24h: number;   // % change
  change7d: number;    // % change
  unit: string;        // "USD/oz"
  sparkline: SparklinePoint[];
  /** Upstream that served this quote. */
  source?: string;
  /** When this quote was fetched (ms epoch). */
  asOf?: number;
  /** False when the feed gives no history, so change24h/change7d are not known. */
  changesAvailable?: boolean;
}

export type CorrelationPeriod = '1h' | '1d' | '7d' | '30d';

export interface CorrelationMatrix {
  period: CorrelationPeriod;
  assets: string[];
  /** Pearson r per pair; null when the two series share too few time-matched points. */
  matrix: (number | null)[][];
  /** Time-matched points behind each cell (0 on the diagonal). */
  overlap: number[][];
}

/** Lot-level cost basis for a single acquisition tranche. */
export interface PortfolioLot {
  id: string;
  units: number;
  costPerUnit: number;
  /** ISO-8601 acquisition timestamp. */
  acquiredAt: string;
  note?: string;
}

export type CostBasisMethod = 'FIFO' | 'HIFO' | 'SpecID';

/** Journal row when units are sold and gain/loss is realized. */
export interface RealizedGainEvent {
  id: string;
  timestamp: string;
  entryId: string;
  symbol: string;
  unitsSold: number;
  salePricePerUnit: number;
  proceedsUsd: number;
  costBasisUsd: number;
  realizedGainUsd: number;
  costBasisMethod: CostBasisMethod;
  lotConsumptions: { lotId: string; units: number; costPerUnit: number }[];
  note?: string;
}

export interface PortfolioEntry {
  id: string;
  symbol: string;
  name: string;
  amount: number;
  buyPrice: number;
  /** 'coinbase' entries are auto-synced; 'manual' entries are user-added */
  source?: 'coinbase' | 'manual';
  /** Lot-level cost basis; migrated from amount+buyPrice when absent. */
  lots?: PortfolioLot[];
}

export interface AlertItem {
  id: string;
  message: string;
  type: 'arbitrage' | 'price' | 'fidelity' | 'premium' | 'info';
  timestamp: number;
  spread?: number;
  value?: number;
  ruleId?: string;
  ruleName?: string;
  dismissed: boolean;
}

export interface NewsItem {
  id: string;
  title: string;
  url: string;
  source: string;
  publishedAt: string;
  snippet?: string;
}

export type ThemeMode = 'dark' | 'light';

// Chart / Trade Decision Types

export interface TradeEvent {
  id: string;
  timestamp: string; // ISO string
  type: 'buy' | 'sell';
  price: number;
  size: number;
  note?: string;
}

export interface TimeSeriesPoint {
  t: string; // ISO string
  v: number;
}

export interface PriceSeries {
  points: TimeSeriesPoint[];
  label: string;
}

export interface Projections {
  base: TimeSeriesPoint[];
  low?: TimeSeriesPoint[];
  high?: TimeSeriesPoint[];
  metadata?: { source: string; generated_at: string };
}

export interface PnLSeries {
  cumulative: TimeSeriesPoint[];
  drawdown?: TimeSeriesPoint[];
  currency: string;
}

export type ChartRange = '1D' | '1W' | '1M' | '3M' | '1Y' | 'MAX' | 'SINCE_TRADE';
export type ScenarioMode = 'realized' | 'forecast' | 'both';

export interface ChartConfig {
  range: ChartRange;
  showProjection: boolean;
  baselinePrice?: number;
  compareTo?: 'spot' | 'benchmark' | 'basket';
  scenario: ScenarioMode;
}

// --- Regime / Fidelity Analysis (Feature 1) ---
export type AnalysisHorizon = '30d' | '90d' | '1y' | 'max';

export interface FidelityScore {
  score: number; // 0-100 Gold Fidelity composite
  corrToGold: number;
  corrToBtc: number;
  corrToEth: number;
  realizedVol: number; // annualized %
  maxDrawdown: number; // % peak-to-trough in window
  regimeLabel: string;
}

export interface RegimeAnalysisResult {
  horizon: AnalysisHorizon;
  paxg: FidelityScore;
  xaut: FidelityScore;
  longCorrelations: { assets: string[]; matrix: number[][] }; // Gold, PAXG, XAUT, BTC, ETH
  rollingCorrs?: Array<{ t: string; gold: number; btc: number }>; // for history of shifts
  dataPoints: number;
  isEstimatedSpot: boolean;
  warnings: string[];
}
