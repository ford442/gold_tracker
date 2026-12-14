import { test as base, expect } from '@playwright/test';

/**
 * Shared E2E fixtures.
 *
 * Blocks the external market APIs so the suite is deterministic and never
 * depends on live CoinGecko / MetalPrice (rate limits, downtime). The app is
 * designed to fall back to realistic mock data when these fail, which is exactly
 * the "full mock mode" the smoke tests target.
 */
const BLOCKED_HOSTS = [
  '**/api.coingecko.com/**',
  '**/api.metalpriceapi.com/**',
  '**/functions/v1/metals-proxy**',
  '**/allorigins.win/**',
  '**/advanced-trade-ws.coinbase.com/**',
  '**/ws.kraken.com/**',
  '**/api.coinbase.com/**',
  '**/api.kraken.com/**',
  '**/api.gemini.com/**',
];

export const METAL_FIXTURE_PRICES: Record<string, number> = {
  XAU: 4112.8,
  XAG: 60.0,
  XPT: 1600.0,
  XPD: 1400.0,
};

export const test = base.extend({
  page: async ({ page }, use) => {
    for (const glob of BLOCKED_HOSTS) {
      await page.route(glob, (route) => route.abort());
    }
    // Spot metals have no mock fallback (the app never invents a price), so serve
    // deterministic fixture quotes in gold-api.com's shape instead of the live feed.
    await page.route('**/api.gold-api.com/price/*', (route) => {
      const symbol = route.request().url().split('/').pop() ?? '';
      const price = METAL_FIXTURE_PRICES[symbol];
      return price === undefined
        ? route.abort()
        : route.fulfill({
            json: { symbol, currency: 'USD', price, updatedAt: '2026-10-07T10:44:00Z' },
            headers: { 'Access-Control-Allow-Origin': '*' },
          });
    });
    await use(page);
  },
});

export { expect };

/** Navigate to a section via its number-key shortcut and wait for the DOM to settle. */
export async function gotoSection(
  page: import('@playwright/test').Page,
  key: '1' | '2' | '3' | '4' | '5',
) {
  await page.locator('body').press(key);
}
