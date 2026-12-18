import { describe, expect, it } from 'vitest';
import {
  buildFiscalChartData,
  buildFiscalSummaryRows,
  computeAllFiscalStats,
  computeFiscalStats,
  fiscalYearLabel,
  FISCAL_CALENDARS,
  monthlyAverages,
} from './fiscalYear';

describe('fiscalYearLabel', () => {
  it('returns calendar year for January start', () => {
    expect(fiscalYearLabel(2023, 0)).toBe('2023');
  });

  it('returns FY label for non-calendar starts', () => {
    expect(fiscalYearLabel(2023, 3)).toBe('FY2023/24');
    expect(fiscalYearLabel(2023, 9)).toBe('FY2023/24');
  });
});

describe('monthlyAverages', () => {
  it('averages prices within the same UTC month', () => {
    const jan1 = Date.UTC(2024, 0, 1);
    const jan15 = Date.UTC(2024, 0, 15);
    const feb1 = Date.UTC(2024, 1, 1);
    const monthly = monthlyAverages([
      [jan1, 100],
      [jan15, 200],
      [feb1, 300],
    ]);
    expect(monthly.get('2024-0')).toBe(150);
    expect(monthly.get('2024-1')).toBe(300);
  });
});

describe('computeFiscalStats', () => {
  it('computes cumulative % from fiscal year start', () => {
    const monthly = new Map<string, number>([
      ['2023-0', 100],
      ['2023-1', 110],
      ['2023-2', 120],
      ['2023-3', 130],
      ['2023-4', 140],
      ['2023-5', 150],
      ['2023-6', 160],
    ]);
    const calendar = FISCAL_CALENDARS.find((c) => c.id === 'calendar')!;
    const stats = computeFiscalStats(monthly, calendar);
    expect(stats.fyReturns.length).toBeGreaterThan(0);
    expect(stats.avgTrajectory[0]).not.toBeNull();
    expect(stats.avgTrajectory[1]).not.toBeNull();
  });
});

/** Test fixture: 6 years of daily prices, rising in even years and falling in odd ones. */
function fixtureHistory(): [number, number][] {
  const start = Date.UTC(2018, 0, 1);
  return Array.from({ length: 365 * 6 }, (_, i) => {
    const ts = start + i * 86_400_000;
    const year = new Date(ts).getUTCFullYear();
    const dayOfYear = i % 365;
    const slope = year % 2 === 0 ? 1 : -1;
    return [ts, 2000 + slope * dayOfYear] as [number, number];
  });
}

describe('computeAllFiscalStats on mixed years', () => {
  it('reports negative calendar years when prices fell', () => {
    const stats = computeAllFiscalStats(fixtureHistory());
    const calendar = stats.find((s) => s.id === 'calendar')!;
    const returns = calendar.fyReturns.filter((r) => r.complete).map((r) => r.returnPct);
    expect(Math.min(...returns)).toBeLessThan(0);
    expect(Math.max(...returns)).toBeGreaterThan(0);
  });
});

describe('buildFiscalChartData', () => {
  it('produces 12 fiscal month points', () => {
    const history = fixtureHistory();
    const stats = computeAllFiscalStats(history);
    const chart = buildFiscalChartData(stats);
    expect(chart).toHaveLength(12);
    expect(chart[0].fiscalMonth).toBe(1);
    expect(chart[11].fiscalMonth).toBe(12);
    expect(chart[0].calendar).not.toBeUndefined();
  });
});

describe('buildFiscalSummaryRows', () => {
  it('includes calendar metadata per row', () => {
    const history = fixtureHistory();
    const stats = computeAllFiscalStats(history);
    const rows = buildFiscalSummaryRows(stats);
    expect(rows).toHaveLength(FISCAL_CALENDARS.length);
    expect(rows[0].label).toBe('Calendar Year');
  });
});
