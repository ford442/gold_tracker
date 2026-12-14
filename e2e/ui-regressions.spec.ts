import { test, expect, gotoSection } from './fixtures';

test('overview cards fill their rows and metal changes have one sign', async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('of chart should be greater than 0')) warnings.push(message.text());
  });
  await page.goto('/');

  const dashboard = page.getByRole('region', { name: 'Live Prices Dashboard' });
  const cards = dashboard.getByRole('article');
  await expect(cards).toHaveCount(6);
  const metals = page.getByRole('region', { name: 'Precious Metals Comparison' });
  const metalCards = metals.getByRole('article');
  await expect(metalCards).toHaveCount(3);
  const table = metals.getByRole('table');
  await expect(table).toContainText('$4,112.80');
  await expect(table).not.toContainText('++');

  for (const group of [cards, metalCards]) {
    const bounds = await group.evaluateAll((elements) => elements.map((el) => {
      const { left, right, top } = el.getBoundingClientRect();
      return { left, right, top };
    }));
    expect(bounds.at(-1)!.right).toBeCloseTo(bounds[2].right, 0);
    expect(bounds[0].top).toBe(bounds[2].top);
  }
  expect(warnings).toEqual([]);
});

test('replay uses selected card price and distinguishable intraday ticks', async ({ page }) => {
  await page.goto('/');
  const dashboard = page.getByRole('region', { name: 'Live Prices Dashboard' });
  const paxg = dashboard.getByRole('article', { name: 'PAX Gold price card' });
  const xaut = dashboard.getByRole('article', { name: 'Tether Gold price card' });
  await expect(paxg).toBeVisible();
  const paxgPrice = await paxg.locator('.mono-num').innerText();
  const xautPrice = await xaut.locator('.mono-num').innerText();
  await gotoSection(page, '4');
  const replay = page.getByRole('region', { name: 'Trade Replay and Projections' });
  const current = replay.getByText('Current', { exact: true }).locator('..');
  await expect(current).toContainText(paxgPrice.replace(/,/g, ''));
  const ticks = replay.locator('.recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value');
  await expect(ticks.first()).toBeVisible();
  const labels = await ticks.allTextContents();
  expect(new Set(labels).size).toBe(labels.length);
  expect(labels.some((label) => /:\d{2}/.test(label))).toBe(true);
  await replay.getByRole('combobox', { name: 'Select asset to focus' }).selectOption('tether-gold');
  await expect(current).toContainText(xautPrice.replace(/,/g, ''));
});

test('unavailable performance history shows a friendly message', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await gotoSection(page, '2');
  const performance = page.getByRole('region', { name: 'Performance Comparison' });
  await expect(performance.getByText('Performance history is temporarily unavailable.')).toBeVisible({ timeout: 45_000 });
  await expect(performance).not.toContainText('Failed to fetch');
});

test('replay can switch away from an asset without price data', async ({ page }) => {
  await page.route('**/api.coingecko.com/api/v3/coins/markets**', (route) => route.fulfill({
    json: [{
      id: 'pax-gold',
      symbol: 'paxg',
      name: 'PAX Gold',
      current_price: 3280.5,
      sparkline_in_7d: { price: [3270, 3280] },
    }],
  }));
  await page.goto('/');
  await expect(page.getByRole('article', { name: 'PAX Gold price card' })).toBeVisible();
  await gotoSection(page, '4');
  const replay = page.getByRole('region', { name: 'Trade Replay and Projections' });
  const selector = replay.getByRole('combobox', { name: 'Select asset to focus' });
  await selector.selectOption('tether-gold');
  await expect(replay.getByText('Waiting for price data to build trade replay chart...')).toBeVisible();
  await selector.selectOption('pax-gold');
  await expect(replay.getByText('Current', { exact: true })).toBeVisible();
});
