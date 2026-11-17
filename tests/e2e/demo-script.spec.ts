import { expect, test } from '@playwright/test';
import { LIVE, LOCKED, STAFF_PIN, balanceOf, signIn, watchErrors } from './helpers';

// The class demo (docs/DEMO-SCRIPT.md) as one test, with separate browser contexts for each person:
// student A on a phone, observer B (another HKU member), a staff member, and a guest.
// It starts and ends with a full demo reset, so it wipes the data of the server it runs against.
const PHONE = { viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true };
const AREA = 'chi-wah-3f-window-seats'; // no seeded reports: one "5" report decides its level

const run = Date.now().toString().slice(-7);

test('the class demo: enter, report, live update, redeem, staff, offer, guest lock, sign-in, reset', async ({ browser, baseURL }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  const studentCtx = await browser.newContext({ ...PHONE, baseURL });
  const observerCtx = await browser.newContext({ baseURL });
  const staffCtx = await browser.newContext({ ...PHONE, baseURL });
  const guestCtx = await browser.newContext({ ...PHONE, baseURL });

  // Start from the seed, as the presenter does before class.
  expect((await studentCtx.request.post('/api/demo/reset', { data: {} })).ok()).toBeTruthy();

  // ── 1. Student A opens the site: no sign-in, straight to Home on a fresh HKU account with the welcome points ──
  const a = await studentCtx.newPage();
  watchErrors(a, 'student', errors);
  await a.goto('/');
  await expect(a).toHaveURL(/\/home$/);
  await expect(a.getByRole('link', { name: /Campus Explorer/ })).toBeVisible();
  expect(await balanceOf(a)).toBe(110);

  // ── 2. Observer B has the campus map open, and the floor of the area A is about to report ──
  await signIn(observerCtx, `ben${run}@connect.hku.hk`, 'Ben');
  const bMap = await observerCtx.newPage();
  watchErrors(bMap, 'observer map', errors);
  await bMap.goto('/campus');
  const reportsLine = bMap.locator('.campusx-legend__reports');
  await expect(reportsLine).toHaveText(/\d+ student reports? · updated/);
  const reportsBefore = Number(/\d+/.exec(await reportsLine.innerText())?.[0]);

  const bFloor = await observerCtx.newPage();
  watchErrors(bFloor, 'observer floor', errors);
  await bFloor.goto('/campus/b/chi-wah?floor=chi-wah-3f');
  const zone = bFloor.getByTestId(`campus-area-${AREA}`);
  await expect(zone).toHaveAccessibleName(/^Window seats: \w+ \d+%/);
  await expect(zone).not.toHaveAccessibleName(/Full 90%/);

  // ── 3. A looks the area up on the map: Campus -> Chi Wah indoors -> 3/F -> Window seats ──
  await a.getByRole('link', { name: /Campus Explorer/ }).click();
  await a.getByRole('link', { name: 'Open Chi Wah Learning Commons indoor map' }).click();
  await a.getByRole('group', { name: 'Floor' }).getByRole('link', { name: '3/F' }).click();
  await a.getByRole('button', { name: /^Window seats: / }).click();
  await a.getByRole('link', { name: 'See details of Window seats' }).click();
  await expect(a).toHaveURL(new RegExp(`/campus/area/${AREA}$`));
  await expect(a.getByRole('heading', { name: 'Window seats · 3/F' })).toBeVisible();
  await expect(a.locator('.campusx-facts')).toContainText('Last updatedNo recent reports');

  // ── 4. A reports it: Report tab -> Chi Wah pin -> 3/F -> tap the area -> level 5, loud ──
  await a.getByRole('link', { name: 'Back to Chi Wah' }).click();
  await a.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Report' }).click();
  await expect(a.getByRole('heading', { name: 'Tap a building to report' })).toBeVisible();
  await a.getByTestId('report-pin-chi-wah').click();
  await a.getByRole('group', { name: 'Floor' }).getByRole('button', { name: '3/F' }).click();
  await a.getByTestId(`report-area-${AREA}`).click();
  await expect(a.getByText('Snapped to Window seats')).toBeVisible();
  await a.getByRole('link', { name: 'Report Window seats' }).click();
  await expect(a).toHaveURL(new RegExp(`/report/${AREA}$`));
  await a.getByRole('radiogroup', { name: 'CROWD LEVEL' }).locator('label').nth(4).click();
  await expect(a.getByRole('radio', { name: '5 Very busy' })).toBeChecked();
  await a.getByRole('radiogroup', { name: 'NOISE LEVEL' }).getByText('Loud', { exact: true }).click();
  await a.getByRole('button', { name: 'Submit report · +10 pts' }).click();

  await expect(a).toHaveURL(new RegExp(`/report/${AREA}/done$`));
  await expect(a.getByRole('heading', { name: 'Report submitted' })).toBeVisible();
  await expect(a.getByText('+10 points')).toBeVisible();
  await expect(a.locator('.report-points__balance')).toContainText('120 pts');

  // ── 5. B sees it without reloading: the zone turns Full and the map counts one more report ──
  await expect(zone).toHaveAccessibleName(/^Window seats: Full 90%/, LIVE);
  await expect(reportsLine).toHaveText(new RegExp(`^${reportsBefore + 1} student reports · updated just now$`), LIVE);

  // ── 6. A redeems the café voucher: 120 - 100 = 20 pts, and it is in the Wallet ──
  await a.getByRole('link', { name: 'Redeem rewards' }).click();
  await expect(a.getByRole('region', { name: 'Points balance' })).toContainText('120 pts');
  await a.getByRole('link', { name: /Café voucher/ }).click();
  await a.getByRole('button', { name: 'Confirm redemption · 100 pts' }).click();
  await expect(a.getByRole('heading', { name: 'Reward redeemed' })).toBeVisible();
  await expect(a.locator('.report-rows')).toContainText('New balance20 pts');
  const code = (await a.locator('.rewards-voucher__code').innerText()).trim();
  expect(code).toMatch(/^UNIGO-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  await a.getByRole('main').getByRole('link', { name: 'Wallet' }).click();
  await expect(a.getByRole('heading', { name: 'Show to staff' })).toBeVisible();
  await expect(a.getByRole('img', { name: 'QR code for staff to scan' })).toBeVisible();
  await expect(a.locator('.wallet-pass__code')).toHaveText(code);

  // ── 7. Staff: PIN, type the code, confirm ──
  const staff = await staffCtx.newPage();
  watchErrors(staff, 'staff', errors);
  await staff.goto('/staff');
  await staff.getByLabel('Staff PIN').fill(STAFF_PIN);
  await staff.getByLabel('Coupon or voucher code').fill(code.toLowerCase());
  await staff.getByRole('button', { name: 'Look up code' }).click();
  await expect(staff.getByRole('heading', { name: 'Café voucher HK$20' })).toBeVisible();
  await expect(staff.locator('.staff-item')).toContainText('Student');
  await staff.getByRole('button', { name: 'Confirm redemption' }).click();
  await expect(staff.locator('.staff-banner--success')).toContainText('Redeemed');

  // ── 8. A's pass flips to the receipt without a reload ──
  await expect(a.getByRole('heading', { level: 1, name: 'Voucher redeemed' })).toBeVisible(LIVE);
  await expect(a.getByRole('img', { name: 'QR code for staff to scan' })).toHaveCount(0);

  // ── 9. A: Beyond Campus, change the starting point, claim an offer, see it in the Wallet ──
  await a.getByRole('link', { name: 'Back to Wallet' }).click();
  await expect(a.getByRole('heading', { level: 1, name: 'My Wallet' })).toBeVisible();
  await a.getByRole('button', { name: 'Back' }).click(); // Wallet -> Home
  await a.getByRole('link', { name: /Beyond Campus/ }).click();
  const location = a.getByRole('link', { name: /^Starting point: / });
  await expect(location).toHaveText(/HKU · Exit B1/);
  await expect(a.locator('.beyond-item')).toHaveCount(4);
  const firstWalk = a.locator('.beyond-item__walk').first();
  const walkFromB1 = await firstWalk.innerText();
  await location.click();
  await a.getByRole('link', { name: /^HKU/ }).click();
  await a.getByRole('button', { name: /^Exit A2/ }).click();
  await expect(location).toHaveText(/HKU · Exit A2/);
  await expect(firstWalk).not.toHaveText(walkFromB1);

  await a.getByRole('link', { name: 'Student offer: 10% off lunch' }).click();
  await expect(a.getByRole('heading', { name: '10% off weekday lunch' })).toBeVisible();
  await a.getByRole('button', { name: 'Claim offer' }).click();
  const saved = a.getByRole('dialog', { name: 'Coupon saved to Wallet' });
  await saved.getByRole('link', { name: 'View in Wallet' }).click();
  await expect(a).toHaveURL(/\/wallet\/.+/);
  await expect(a.getByRole('heading', { name: '10% off weekday lunch' })).toBeVisible();
  await a.getByRole('button', { name: 'Back' }).click(); // pass -> Wallet
  await expect(a).toHaveURL(/\/wallet$/);
  const walletLists = a.locator('.wallet__list');
  await expect(walletLists.first()).toContainText('10% off weekday lunch'); // Active
  await expect(walletLists.last()).toContainText('Café voucher HK$20'); // Used & expired

  // ── 10. A guest (non-HKU email) can browse but sees the locked state on Report and Wallet ──
  await signIn(guestCtx, `gus${run}@gmail.com`, 'Gus');
  const guest = await guestCtx.newPage();
  watchErrors(guest, 'guest', errors);
  for (const path of ['/report', '/wallet']) {
    await guest.goto(path);
    await expect(guest.getByRole('heading', { name: LOCKED })).toBeVisible();
  }
  await guest.goto('/campus');
  await expect(guest.locator('.campusx-map__building')).toHaveCount(12);

  // ── 11. A signs out (Profile) and shows the email + code sign-in on a new account ──
  await a.getByRole('button', { name: 'Back' }).click(); // Wallet -> Home
  await a.getByRole('link', { name: 'Open profile' }).click();
  await a.getByRole('button', { name: 'Sign out' }).click();
  await a.getByRole('link', { name: 'Get started' }).click();
  await a.getByLabel('HKU email').fill(`amy${run}@connect.hku.hk`);
  await a.getByRole('button', { name: 'Continue' }).click();
  await expect(a.getByRole('region', { name: 'Simulated email' })).toBeVisible();
  await a.getByRole('button', { name: 'Use this code' }).click();
  await a.getByRole('button', { name: 'Verify email' }).click();
  await a.getByLabel('Display name').fill('Amy');
  await a.getByRole('button', { name: 'Start exploring' }).click();
  await expect(a).toHaveURL(/\/home$/);
  expect(await balanceOf(a)).toBe(110);
  await a.getByRole('link', { name: 'Open profile' }).click();
  await expect(a.getByRole('heading', { name: 'Amy' })).toBeVisible();

  // ── 12. Profile -> Demo tools: a full reset removes every account; A is back on Welcome ──
  await bMap.goto('/profile');
  await bMap.getByRole('link', { name: 'Demo tools' }).click();
  await bMap.getByRole('button', { name: 'Reset demo data' }).click();
  const confirm = bMap.getByRole('dialog', { name: 'Reset demo data?' });
  await confirm.getByRole('checkbox', { name: /Keep accounts signed in/ }).uncheck();
  await confirm.getByRole('button', { name: 'Reset now' }).click();
  await expect(confirm).toHaveCount(0);

  // A signed out earlier, so this browser shows Welcome instead of entering automatically again.
  await expect(a.getByRole('link', { name: 'Get started' })).toBeVisible(LIVE);
  await expect(a).toHaveURL(/\/$/);
  const info = (await (await studentCtx.request.get('/api/demo/info')).json()) as { counts: { walletItems: number } };
  expect(info.counts.walletItems).toBe(0);
  expect(((await (await studentCtx.request.get('/api/me')).json()) as { user: unknown }).user).toBeNull();

  expect(errors).toEqual([]);

  for (const context of [studentCtx, observerCtx, staffCtx, guestCtx]) await context.close();
});
