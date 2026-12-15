import { test, expect, gotoSection } from './fixtures';

/**
 * The e2e harness blocks CoinGecko, so crypto prices fall back to mock data.
 * Simulated data must never be presented as live or drive trade signals.
 */
test.describe('simulated data is never presented as live', () => {
  test('overview: loud banner, honest heading, stamped + greyed prices, no suggestions', async ({ page }) => {
    await page.goto('/');

    const banner = page.getByTestId('mock-data-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(/simulated data/i);
    await expect(banner).toContainText(/trade suggestions/i);

    const dashboard = page.getByRole('region', { name: 'Live Prices Dashboard' });
    await expect(dashboard.getByRole('heading', { name: 'Simulated Prices' })).toBeVisible();
    await expect(dashboard.getByText('Live Prices', { exact: true })).toHaveCount(0);

    // Crypto card: simulated stamp with time, value greyed.
    const paxg = dashboard.getByRole('article', { name: 'PAX Gold price card' });
    await expect(paxg.locator('.price-stamp')).toContainText(/^as of .+ · Simulated \(demo data\)$/);
    await expect(paxg.locator('.mono-num')).toHaveClass(/sim-grey/);
    // A premium-vs-spot badge computed from a made-up price is hidden.
    await expect(paxg).not.toContainText('vs spot');

    // Spot gold is a real feed: stays live, not greyed, and carries its own source stamp.
    const gold = dashboard.getByRole('article', { name: 'Spot Gold price card' });
    await expect(gold.locator('.price-stamp')).toContainText(/as of .+ · gold-api\.com/);
    await expect(gold.locator('.mono-num')).not.toHaveClass(/sim-grey/);
    await expect(gold).toContainText('Live');

    // Suggestions suppressed — and not replaced by a "Market is Balanced" claim.
    const suppressed = page.getByTestId('trade-suggestions-suppressed');
    await expect(suppressed).toContainText(/disabled/i);
    await expect(page.getByText('Market is Balanced')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Execute Swap/i })).toHaveCount(0);

    // Arbitrage/alerts panel: spread paused, no opportunity colouring.
    await expect(page.getByTestId('arb-spread-suppressed')).toContainText(/paused/i);
  });

  test('markets: arbitrage monitor is labelled MOCK, greyed, and cannot execute', async ({ page }) => {
    await page.goto('/');
    await gotoSection(page, '5');

    await expect(page.getByTestId('arb-trust-label')).toHaveText('MOCK');
    await expect(page.getByText('● LIVE')).toHaveCount(0);
    await expect(page.getByTestId('arb-suppressed-banner')).toBeVisible();
    await expect(page.getByRole('button', { name: /ARB DISABLED/i })).toBeDisabled();
    await expect(page.getByRole('button', { name: /EXECUTE ARB|DRY RUN ARB/i })).toHaveCount(0);

    // Every leg carries its own as-of time.
    await expect(page.getByText(/^(as of .+|demo data)$/).first()).toBeVisible();
  });
});
