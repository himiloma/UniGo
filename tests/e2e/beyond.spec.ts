import { expect, test } from '@playwright/test';
import { LOCKED, signIn, watchErrors } from './helpers';

// Beyond Campus (explore, location, search, filters, place, menu, offer) and the Demo tools page.
// Accounts are created through the API with the demo sign-in code; each run uses fresh addresses.
const run = Date.now().toString().slice(-7);
const PLACES = ['#24 Foodstation', 'Twenty One from Eight', 'Tori Mama', 'Po Kee'];

test('HKU student explores, sets a location, searches, filters, opens a place and claims its offer', async ({ page }) => {
  const errors: string[] = [];
  watchErrors(page, 'beyond', errors);
  await signIn(page, `b${run}@connect.hku.hk`, 'Beyond Tester');
  await page.goto('/home');
  await page.getByRole('link', { name: /Beyond Campus/ }).click();

  // Explore: the four places, promoted ones first, from the default starting point.
  await expect(page.getByRole('heading', { level: 1, name: 'Beyond Campus' })).toBeVisible();
  const cards = page.locator('.beyond-item');
  const location = page.getByRole('link', { name: /^Starting point: / });
  await expect(location).toHaveText(/HKU · Exit B1/);
  await expect(cards).toHaveCount(4);
  await expect(cards.locator('.beyond-item__name')).toHaveText(PLACES);
  await expect(page.locator('.beyond-explore__meta')).toHaveText(/4\s*places\s*Nearest first/);
  const walkFromB1 = await cards.locator('.beyond-item__walk').allInnerTexts();
  expect(walkFromB1.every((label) => /^~\d+ min · /.test(label))).toBeTruthy();

  // Location: area -> station exit; it is saved to the user and the walking times change.
  await location.click();
  await expect(page).toHaveURL(/\/beyond\/location$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Set location' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Use current location/ })).toBeDisabled();
  await expect(page.getByRole('link', { name: /Sai Ying Pun/ })).toHaveAttribute('href', '/beyond/location/sai-ying-pun');
  await page.getByRole('link', { name: /^HKU/ }).click();
  await expect(page).toHaveURL(/\/beyond\/location\/hku$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Choose a station exit' })).toBeVisible();
  await page.getByRole('button', { name: /^Exit A2/ }).click();
  await expect(page).toHaveURL(/\/beyond$/);
  await expect(location).toHaveText(/HKU · Exit A2/);
  expect(((await (await page.request.get('/api/me')).json()) as { user: { startingPointId: string } }).user.startingPointId).toBe('hku-mtr-a2');
  await expect(cards).toHaveCount(4);
  await expect(cards.locator('.beyond-item__walk')).not.toHaveText(walkFromB1);

  // Search: suggestions, live results, an empty state.
  await page.getByRole('link', { name: 'Search places or categories' }).click();
  await expect(page).toHaveURL(/\/beyond\/search$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Search Beyond Campus' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Try a search' })).toBeVisible();
  await page.getByRole('button', { name: 'Search for Ramen' }).click();
  await expect(page).toHaveURL(/\/beyond\/search\?q=Ramen$/);
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('Tori Mama');
  const field = page.getByRole('textbox', { name: 'Search places or categories' });
  await expect(field).toHaveValue('Ramen');
  await field.fill('zzzz');
  await expect(page.getByText('No places match “zzzz”')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page).toHaveURL(/\/beyond\/search$/);
  await expect(page.getByRole('heading', { name: 'Try a search' })).toBeVisible();
  await field.fill('coffee');
  await expect(page).toHaveURL(/\/beyond\/search\?q=coffee$/);
  await expect(cards.first()).toContainText('Twenty One from Eight');
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/beyond$/);

  // Tabs.
  await page.getByRole('tab', { name: 'Study spots' }).click();
  await expect(page).toHaveURL(/\/beyond\?tab=study$/);
  await expect(page.getByText('No places match')).toBeVisible();
  await expect(page.getByText('There are no places in this category yet.')).toBeVisible();
  await page.getByRole('tab', { name: 'Food & drink' }).click();
  await expect(cards).toHaveCount(4);
  await page.getByRole('tab', { name: 'All' }).click();
  await expect(page).toHaveURL(/\/beyond$/);

  // Filters: a page of its own; the button counts the results as the choices change.
  await page.getByRole('link', { name: 'Filters', exact: true }).click();
  await expect(page).toHaveURL(/\/beyond\/filters$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Filters' })).toBeVisible();
  const clear = page.getByRole('button', { name: 'Clear all' });
  await expect(clear).toBeDisabled();
  const show = page.getByRole('link', { name: /^Show results/ });
  await expect(show).toHaveText('Show results · 4');
  await page.getByRole('group', { name: 'Place type' }).getByText('Café', { exact: true }).click();
  await expect(page).toHaveURL(/\/beyond\/filters\?type=cafe$/);
  await expect(page.getByRole('radio', { name: 'Café' })).toBeChecked();
  await expect(show).toHaveText('Show results · 1');
  await page.getByRole('group', { name: 'Budget per person' }).getByText('≤ HK$50', { exact: true }).click();
  await expect(show).toHaveText('Show results · 0');
  await clear.click();
  await expect(page).toHaveURL(/\/beyond\/filters$/);
  await expect(page.getByRole('group', { name: 'Place type' }).getByRole('radio', { name: 'Any' })).toBeChecked();
  await page.getByRole('group', { name: 'Walking time' }).getByText('≤ 5 min', { exact: true }).click();
  await expect(page).toHaveURL(/maxWalk=5/);
  await page.getByRole('group', { name: 'Walking time' }).getByText('Any', { exact: true }).click();
  await page.getByRole('checkbox', { name: 'Has an HKU offer' }).check();
  await expect(page).toHaveURL(/\/beyond\/filters\?offer=1$/);
  await expect(show).toHaveText('Show results · 3');
  await show.click();
  await expect(page).toHaveURL(/\/beyond\?offer=1$/);
  await expect(page.getByRole('link', { name: 'Filters, 1 applied' })).toBeVisible();
  await expect(cards).toHaveCount(3);

  // Place (venue layout): photos, hours, offer, menu, OpenRice, directions.
  await page.getByRole('link', { name: '#24 Foodstation', exact: true }).click();
  await expect(page).toHaveURL(/\/beyond\/places\/foodstation$/);
  await expect(page.getByRole('heading', { level: 1, name: '#24 Foodstation' })).toBeVisible();
  await expect(page.getByText('Venue details')).toBeVisible();
  await expect(page.locator('.beyond-carousel__count')).toHaveText('1 / 3');
  await page.getByRole('button', { name: 'Next photo' }).click();
  await expect(page.locator('.beyond-carousel__count')).toHaveText('2 / 3');
  await expect(page.locator('.beyond-venue__hours > div')).toHaveCount(2);
  await expect(page.locator('.beyond-venue__hours')).toContainText('Monday–Saturday');
  await expect(page.locator('.beyond-venue__walk')).toHaveText(/^~\d+ min · /);
  await expect(page.getByRole('link', { name: /HKU exclusive.*10% off weekday lunch/ })).toHaveAttribute('href', '/offers/foodstation-lunch');
  const openrice = page.getByRole('link', { name: /View on OpenRice/ });
  await expect(openrice).toHaveAttribute('href', /openrice\.com/);
  await expect(openrice).toHaveAttribute('target', '_blank');
  await expect(openrice).toHaveAttribute('rel', /noopener/);
  const directions = page.getByRole('link', { name: /Get directions/ });
  await expect(directions).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\/dir\/\?.*travelmode=walking/);
  await expect(directions).toHaveAttribute('target', '_blank');
  await expect(page.getByRole('link', { name: 'Location map — open Google Maps' })).toHaveAttribute('target', '_blank');

  // Menu preview.
  await page.getByRole('link', { name: /Preview menu/ }).click();
  await expect(page).toHaveURL(/\/beyond\/places\/foodstation\/menu$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Menu preview' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Menu of #24 Foodstation' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Full menu on OpenRice/ })).toHaveAttribute('href', /openrice\.com.*\/menus$/);
  await page.getByRole('button', { name: 'Back to place' }).click();
  await expect(page).toHaveURL(/\/beyond\/places\/foodstation$/);

  // Back keeps the list as it was.
  await page.getByRole('button', { name: 'Back to places' }).click();
  await expect(page).toHaveURL(/\/beyond\?offer=1$/);
  await expect(cards).toHaveCount(3);

  // The compact "place" layout (Tori Mama): one photo, a Visit section, no menu.
  await page.getByRole('link', { name: 'Tori Mama', exact: true }).click();
  await expect(page.getByText('Place details')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Visit' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Preview menu/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Get directions/ })).toBeVisible();
  await page.getByRole('button', { name: 'Back to places' }).click();

  // Offer: claim, saved sheet, then the pass in the Wallet.
  await page.getByRole('link', { name: 'Student offer: 10% off lunch' }).click();
  await expect(page).toHaveURL(/\/offers\/foodstation-lunch$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Offer details' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '10% off weekday lunch' })).toBeVisible();
  await expect(page.locator('.offer-terms')).toContainText(/Who can claim.*Valid until31 December 2026.*When to useMon–Fri, noon–4 pm/s);
  await page.getByRole('button', { name: 'Claim offer' }).click();
  const saved = page.getByRole('dialog', { name: 'Coupon saved to Wallet' });
  await expect(saved).toBeVisible();
  await expect(saved).toContainText('10% off weekday lunch · #24 Foodstation');
  await expect(saved.getByRole('link', { name: 'Keep browsing' })).toHaveAttribute('href', '/beyond');
  await expect(saved.getByRole('link', { name: 'View in Wallet' })).toHaveAttribute('href', /^\/wallet\/.+/);
  await page.keyboard.press('Escape');
  await expect(saved).toBeHidden();
  await expect(page.getByRole('button', { name: 'Claim offer' })).toHaveCount(0);
  await page.getByRole('link', { name: 'View claimed offer' }).click();
  await expect(page).toHaveURL(/\/wallet\/.+/);
  await expect(page.getByRole('heading', { name: 'Show to staff' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '10% off weekday lunch' })).toBeVisible();
  await expect(page.getByText('Mon–Fri, noon–4 pm · one dine-in main')).toBeVisible();

  // A second claim is refused by the server.
  const again = await page.request.post('/api/offers/foodstation-lunch/claim');
  expect(again.status()).toBe(409);
  expect(errors).toEqual([]);
});

test('guest can browse places but offers are locked', async ({ page }) => {
  await signIn(page, `g${run}@gmail.com`, 'Guest Tester');
  await page.goto('/beyond');
  await expect(page.locator('.beyond-item')).toHaveCount(4);

  await page.getByRole('link', { name: 'Student offer: 10% off lunch' }).click();
  await expect(page.getByRole('heading', { name: '10% off weekday lunch' })).toBeVisible();
  await expect(page.getByRole('heading', { name: LOCKED })).toBeVisible();
  await expect(page.getByRole('button', { name: /Claim offer/ })).toHaveCount(0);
  expect((await page.request.post('/api/offers/foodstation-lunch/claim')).status()).toBe(403);
});

test('demo tools: PIN, sign-in codes, simulate and reset', async ({ page }) => {
  const email = `d${run}@connect.hku.hk`;
  await signIn(page, email, 'Demo Tester');
  // Reached from Profile, like Pair devices and About.
  await page.goto('/profile');
  await page.getByRole('link', { name: 'Demo tools' }).click();
  await expect(page).toHaveURL(/\/demo$/);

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
