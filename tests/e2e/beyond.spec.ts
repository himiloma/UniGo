import { expect, test, type Page } from '@playwright/test';

// Beyond Campus (list, place, offer) and the Demo tools page.
// Accounts are created through the API with the demo sign-in code; each run uses fresh addresses.
const run = Date.now().toString().slice(-7);

async function signIn(page: Page, email: string, name: string) {
  const requested = await page.request.post('/api/auth/request-code', { data: { email } });
  const { demoCode } = (await requested.json()) as { demoCode: string };
  expect((await page.request.post('/api/auth/verify', { data: { email, code: demoCode } })).ok()).toBeTruthy();
  expect((await page.request.patch('/api/me', { data: { displayName: name } })).ok()).toBeTruthy();
}

test('HKU student finds a place, claims its offer and sees it in the Wallet', async ({ page }) => {
  await signIn(page, `b${run}@connect.hku.hk`, 'Beyond Tester');
  await page.goto('/home');
  await page.getByRole('link', { name: /Beyond Campus/ }).click();

  // List: every place, nearest first from the default starting point.
  const cards = page.locator('.beyond-card');
  await expect(page.getByRole('button', { name: /Starting point: HKU MTR Exit B1/ })).toBeVisible();
  await expect(cards).toHaveCount(11);
  await expect(page.getByText('Nearest first')).toBeVisible();
  const minutes = await cards.locator('.beyond-card__facts span:last-child').allInnerTexts();
  const walk = minutes.map((label) => Number(/~(\d+) min/.exec(label)?.[1]));
  expect(walk).toEqual([...walk].sort((a, b) => a - b));

  // Starting point: saved to the user, walking times change.
  await page.getByRole('button', { name: /Starting point/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Starting point' });
  await expect(sheet.getByRole('heading', { name: 'On campus' })).toBeVisible();
  await expect(sheet.getByRole('heading', { name: 'MTR' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Main Library' }).click();
  await expect(page.getByRole('button', { name: /Starting point: Main Library/ })).toBeVisible();
  expect(((await (await page.request.get('/api/me')).json()) as { user: { startingPointId: string } }).user.startingPointId).toBe('main-library');

  // Search: live results and an empty state.
  const search = page.getByRole('searchbox', { name: 'Search places or categories' });
  await search.fill('ramen');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('Tori Mama');
  await search.fill('zzzz');
  await expect(page.getByRole('heading', { name: 'No places match' })).toBeVisible();
  await page.getByRole('button', { name: 'Reset search' }).click();
  await expect(cards).toHaveCount(11);

  // Tabs and filters.
  await page.getByRole('tab', { name: 'Study spots' }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('Shek Tong Tsui Public Library');
  await page.getByRole('tab', { name: 'All' }).click();
  await page.getByRole('button', { name: 'Filters' }).click();
  const filters = page.getByRole('dialog', { name: 'Filters' });
  await filters.getByRole('button', { name: 'Student offer' }).click();
  await filters.getByRole('button', { name: 'Show places' }).click();
  await expect(page.getByRole('button', { name: 'Filters, 1 applied' })).toBeVisible();
  await expect(cards).toHaveCount(3);

  // Place detail.
  await page.getByRole('link', { name: '#24 Foodstation', exact: true }).click();
  await expect(page).toHaveURL(/\/beyond\/places\/foodstation$/);
  await expect(page.getByRole('heading', { level: 1, name: '#24 Foodstation' })).toBeVisible();
  await expect(page.locator('.beyond-hours tr')).toHaveCount(7);
  await expect(page.locator('.beyond-hours tr.is-today')).toHaveCount(1);
  await expect(page.locator('.beyond-place__facts')).toContainText(/min · .+ from Main Library/);
  const maps = page.getByRole('link', { name: /Open in Maps/ });
  await expect(maps).toHaveAttribute('target', '_blank');
  await expect(maps).toHaveAttribute('rel', /noopener/);
  await expect(page.getByRole('link', { name: /Menu on OpenRice/ })).toHaveAttribute('href', /openrice\.com/);

  // Back keeps the list as it was.
  await page.getByRole('button', { name: 'Back to places' }).click();
  await expect(page.getByRole('button', { name: 'Filters, 1 applied' })).toBeVisible();
  await expect(cards).toHaveCount(3);

  // Offer: claim, saved sheet, then the pass in the Wallet.
  await page.getByRole('link', { name: 'Student offer: 10% off lunch' }).click();
  await expect(page).toHaveURL(/\/offers\/foodstation-lunch$/);
  await expect(page.getByRole('heading', { name: '10% off weekday lunch' })).toBeVisible();
  await expect(page.getByText('+5 points')).toBeVisible();
  await expect(page.getByText('31 Dec 2026')).toBeVisible();
  await page.getByRole('button', { name: 'Claim offer · free' }).click();
  const saved = page.getByRole('dialog', { name: 'Coupon saved to Wallet' });
  await expect(saved).toBeVisible();
  await expect(saved.getByRole('link', { name: 'Keep browsing' })).toBeVisible();
  await saved.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Claim offer · free' })).toHaveCount(0);
  await expect(page.getByText('In your Wallet', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'View in Wallet' }).click();
  await expect(page).toHaveURL(/\/wallet\/.+/);

  // A second claim is refused by the server.
  const again = await page.request.post('/api/offers/foodstation-lunch/claim');
  expect(again.status()).toBe(409);
});

test('guest can browse places but offers are locked', async ({ page }) => {
  await signIn(page, `g${run}@gmail.com`, 'Guest Tester');
  await page.goto('/beyond');
  await expect(page.locator('.beyond-card')).toHaveCount(11);

  await page.getByRole('link', { name: 'Student offer: 10% off lunch' }).click();
  await expect(page.getByRole('heading', { name: '10% off weekday lunch' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Verify your HKU email to unlock' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Claim offer/ })).toHaveCount(0);
  expect((await page.request.post('/api/offers/foodstation-lunch/claim')).status()).toBe(403);
});

test('demo tools: PIN, sign-in codes, simulate and reset', async ({ page }) => {
  const email = `d${run}@connect.hku.hk`;
  await signIn(page, email, 'Demo Tester');
  await page.goto('/demo');

  await expect(page.getByLabel('PIN 2 5 8 0')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open staff page' })).toHaveAttribute('href', '/staff');
  await expect(page.locator('.demo-codes__row').filter({ hasText: email })).toContainText('Used');

  // Simulate: 5 students report "Full" on one area.
  const area = page.getByLabel('Area');
  const firstArea = await area.locator('optgroup option').first().getAttribute('value');
  await area.selectOption(firstArea);
  await page.getByRole('button', { name: '5 Full' }).click();
  await page.getByRole('button', { name: 'Add 5 reports' }).click();
  const result = page.locator('.demo-result');
  await expect(result).toContainText('5 reports added');
  await expect(result.locator('.demo-result__row')).toHaveCount(1);
  await expect(result.locator('.ui-crowd')).toContainText(/Busy|Full/);

  // Reset asks first; keeping accounts leaves this user signed in.
  await page.getByRole('button', { name: 'Reset demo data' }).click();
  const confirm = page.getByRole('dialog', { name: 'Reset demo data?' });
  await expect(confirm.getByRole('checkbox', { name: /Keep accounts signed in/ })).toBeChecked();
  await confirm.getByRole('button', { name: 'Reset now' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(page.getByText('No codes yet')).toBeVisible();
  expect(((await (await page.request.get('/api/me')).json()) as { user: unknown }).user).not.toBeNull();
});
