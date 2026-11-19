import { expect, test, type Page } from '@playwright/test';

// Campus Explorer: map -> building -> area -> directions, list filters, live updates, guest lock.
// Set SHOTS=<dir> to also save a screenshot of every screen.
const AREA = 'chi-wah-2f-northwest-corner';
const stamp = Date.now().toString().slice(-7);

/** Sign in through the API (demo mode returns the code); the page shares the cookie. */
async function signIn(page: Page, email: string) {
  const requested = await page.request.post('/api/auth/request-code', { data: { email } });
  const { demoCode } = await requested.json();
  const verified = await page.request.post('/api/auth/verify', { data: { email, code: demoCode } });
  expect(verified.ok()).toBeTruthy();
  await page.request.patch('/api/me', { data: { displayName: 'Tester' } });
  await page.request.put('/api/me/starting-point', { data: { startingPointId: 'hku-mtr-b1' } });
}

async function shot(page: Page, name: string) {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
}

test('HKU member goes from the map to a building, an area and its directions', async ({ page }) => {
  await signIn(page, `c${stamp}@connect.hku.hk`);
  await page.goto('/campus');

  await expect(page.getByRole('heading', { name: 'Campus Explorer' })).toBeVisible();
  await expect(page.getByText(/\d+ reports? in the last 30 min/)).toBeVisible();
  await expect(page.getByText('HKU MTR Exit B1')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Crowd levels' }).getByRole('listitem')).toHaveCount(5);
  await shot(page, 'map');

  await page.getByRole('link', { name: /^Chi Wah Learning Commons: \d/ }).click();
  await expect(page).toHaveURL(/\/campus\/b\/chi-wah$/);
  await expect(page.getByRole('heading', { name: 'Chi Wah Learning Commons' })).toBeVisible();
  await page.getByRole('tab', { name: '2/F' }).click();
  await expect(page.getByRole('heading', { name: 'Areas on 2/F' })).toBeVisible();
  await shot(page, 'building');

  await page.getByRole('link', { name: /^Northwest corner: \d/ }).click();
  await expect(page).toHaveURL(new RegExp(`/campus/area/${AREA}$`));
  await expect(page.getByRole('heading', { name: 'Northwest corner' })).toBeVisible();
  await expect(page.getByText('Chi Wah Learning Commons · 2/F')).toBeVisible();
  await expect(page.getByRole('img', { name: /Typical crowd level by hour/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Report this area' })).toHaveAttribute('href', `/report/${AREA}`);
  await expect(page.getByRole('link', { name: 'See less busy places' })).toHaveAttribute('href', '/campus?view=list&type=study');
  await shot(page, 'area');

  await page.getByRole('link', { name: 'Directions' }).click();
  await expect(page).toHaveURL(new RegExp(`/campus/area/${AREA}/route$`));
  const steps = page.getByRole('list').filter({ hasText: 'Go to 2/F · Northwest corner' }).getByRole('listitem');
  await expect(steps).toHaveCount(4);
  await expect(steps.last()).toContainText('Go to 2/F · Northwest corner');
  await expect(page.getByRole('link', { name: /I’ve arrived/ })).toHaveAttribute('href', `/report/${AREA}`);
  const walk = page.locator('.campus-route__walk');
  const walkFromMtr = await walk.innerText();
  await shot(page, 'route');

  // Changing the starting point updates the walk estimate.
  await page.getByRole('button', { name: 'Change' }).click();
  await expect(page.getByRole('dialog', { name: 'Starting point' })).toBeVisible();
  await shot(page, 'starting-point');
  await page.getByRole('dialog').getByRole('button', { name: 'Chi Wah Learning Commons' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.locator('.campus-start__name')).toHaveText('Chi Wah Learning Commons');
  await expect(walk).not.toHaveText(walkFromMtr);

  // Back goes to the area, then to its floor of the building.
  await page.getByRole('button', { name: /Back to Northwest corner/ }).click();
  await page.getByRole('button', { name: /Back to Chi Wah/ }).click();
  await expect(page).toHaveURL(/\/campus\/b\/chi-wah\?floor=chi-wah-2f$/);
  await expect(page.getByRole('tab', { name: '2/F' })).toHaveAttribute('aria-selected', 'true');
});

test('the list view filters areas and sorts least busy first', async ({ page }) => {
  await signIn(page, `l${stamp}@connect.hku.hk`);
  await page.goto('/campus');
  await page.getByRole('tab', { name: 'List' }).click();
  await expect(page).toHaveURL(/view=list/);

  const rows = page.locator('main li a[href^="/campus/area/"]');
  const all = (await (await page.request.get('/api/campus/areas')).json()).areas.length;
  await expect(page.getByText(`${all} areas · least busy first`)).toBeVisible();
  const levels = await rows.locator('.ui-crowd__num').allInnerTexts();
  expect(levels).toEqual([...levels].sort());
  await shot(page, 'list');

  await page.getByRole('button', { name: 'Canteen' }).click();
  await expect(page.getByText(/^3 areas · least busy first$/)).toBeVisible();
  await expect(rows).toHaveCount(3);
  await shot(page, 'list-filtered');

  await page.getByRole('button', { name: 'Quiet zone' }).click();
  await expect(page.getByRole('heading', { name: 'No areas match' })).toBeVisible();
  await shot(page, 'list-empty');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(rows).toHaveCount(all);
});

test('an area updates live when other students report', async ({ page }) => {
  await signIn(page, `v${stamp}@connect.hku.hk`);
  await page.goto(`/campus/area/${AREA}`);
  await expect(page.getByRole('heading', { name: 'Northwest corner' })).toBeVisible();

  const before = (await (await page.request.get(`/api/campus/areas/${AREA}`)).json()).area.crowd.reportCount;
  const res = await page.request.post('/api/demo/simulate', { data: { areaId: AREA, count: 3 } });
  expect(res.ok()).toBeTruthy();

  // No reload: the live poll picks the new reports up.
  const level = page.locator('.campus-level');
  await expect(level).toContainText(`${before + 3} reports · newest just now`, { timeout: 8000 });
  await expect(level).toContainText('Live');
  await shot(page, 'area-live');
});

test('a guest can browse but sees reporting locked', async ({ page }) => {
  await signIn(page, `g${stamp}@gmail.com`);
  await page.goto(`/campus/area/${AREA}`);

  await expect(page.getByRole('button', { name: 'Report this area' })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'Verify your HKU email to unlock' })).toBeVisible();
  await shot(page, 'area-guest');

  await page.getByRole('link', { name: 'Directions' }).click();
  await expect(page.getByRole('button', { name: /I’ve arrived/ })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'Verify your HKU email to unlock' })).toBeVisible();
  await shot(page, 'route-guest');
});

test('the map is the prototype drawing and Chi Wah 1/F is the floor picture with tappable areas', async ({ page }) => {
  await signIn(page, `m${stamp}@connect.hku.hk`);
  await page.goto('/campus');

  // Twelve blocks, each with a name and "<n> <Label>"; no "you are here" dot for an MTR starting point.
  await expect(page.locator('.campus-map__building')).toHaveCount(12);
  await expect(page.getByTestId('campus-building-print-shop')).toContainText(/Print Shop\s*\d (Empty|Light|Moderate|Busy|Full)/);
  await expect(page.locator('.campus-map')).not.toContainText('%');
  await expect(page.locator('.campus-map__here')).toHaveCount(0);
  const box = await page.getByTestId('campus-building-print-shop').boundingBox();
  expect(box!.width).toBeGreaterThan(44);

  // A campus building as the starting point puts the dot on the map, labelled with its name.
  await page.request.put('/api/me/starting-point', { data: { startingPointId: 'main-library' } });
  await page.reload();
  await expect(page.locator('.campus-map__here')).toContainText('Main Library');
  await shot(page, 'map-here');

  await page.getByTestId('campus-building-chi-wah').click();
  await expect(page).toHaveURL(/\/campus\/b\/chi-wah$/);
  await expect(page.locator('.campus-photo__img')).toHaveAttribute('src', '/assets/campus/chi-wah-floor.jpg');
  expect(await page.locator('.campus-photo__img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(1125);
  await expect(page.locator('.campus-photo__zone')).toHaveCount(7);
  await expect(page.getByRole('heading', { name: 'Areas on 1/F' })).toBeVisible();
  await shot(page, 'building-photo');

  // The smallest outline is still tappable (through its badge) and opens the area.
  await page.getByRole('link', { name: /^Study Room 3 · Zone F: \d/ }).first().click();
  await expect(page).toHaveURL(/\/campus\/area\/chi-wah-1f-study-room-3$/);
  await expect(page.getByRole('heading', { name: 'Study Room 3 · Zone F' })).toBeVisible();

  // Other floors keep the block plan.
  await page.goto('/campus/b/chi-wah?floor=chi-wah-2f');
  await expect(page.locator('.campus-plan__area')).toHaveCount(4);
  await expect(page.locator('.campus-photo')).toHaveCount(0);
});
