import { expect, test, type BrowserContext, type Page } from '@playwright/test';

// The class demo (docs/DEMO-SCRIPT.md) as one test, with separate browser contexts for each person:
// student A on a phone, observer B (another HKU member), a staff member, and a guest.
// It starts and ends with a full demo reset, so it wipes the data of the server it runs against.
const PHONE = { viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true };
const STAFF_PIN = '2580';
const AREA = 'chi-wah-3f-window-seats'; // no seeded reports: one "5 Full" report decides its level
const LIVE = { timeout: 8000 }; // two live polls (2.5 s each) plus a refetch

const run = Date.now().toString().slice(-7);

/** Sign a context in through the API (demo mode returns the code). */
async function signInByApi(context: BrowserContext, email: string, name: string) {
  const requested = await context.request.post('/api/auth/request-code', { data: { email } });
  const { demoCode } = (await requested.json()) as { demoCode: string };
  expect((await context.request.post('/api/auth/verify', { data: { email, code: demoCode } })).ok()).toBeTruthy();
  expect((await context.request.patch('/api/me', { data: { displayName: name } })).ok()).toBeTruthy();
}

/** Fail the test on any console error or uncaught exception in this page. */
function watchErrors(page: Page, who: string, errors: string[]) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`${who}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`${who}: ${err.message}`));
}

test('the class demo: report, live update, redeem, staff, offer, guest lock, reset', async ({ browser, baseURL }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  const studentCtx = await browser.newContext({ ...PHONE, baseURL });
  const observerCtx = await browser.newContext({ baseURL });
  const staffCtx = await browser.newContext({ ...PHONE, baseURL });
  const guestCtx = await browser.newContext({ ...PHONE, baseURL });

  // Start from the seed, as the presenter does before class.
  expect((await studentCtx.request.post('/api/demo/reset', { data: {} })).ok()).toBeTruthy();

  // ── 1. Student A signs in with an HKU email and lands on Home with the welcome points ──
  const a = await studentCtx.newPage();
  watchErrors(a, 'student', errors);
  await a.goto('/');
  await a.getByRole('link', { name: 'Get started' }).click();
  await a.getByLabel('HKU email').fill(`amy${run}@connect.hku.hk`);
  await a.getByRole('button', { name: 'Continue' }).click();
  await expect(a.getByRole('region', { name: 'Simulated email' })).toBeVisible();
  await a.getByRole('button', { name: 'Use this code' }).click();
  await a.getByRole('button', { name: 'Verify email' }).click();
  await a.getByLabel('Display name').fill('Amy');
  await a.getByRole('button', { name: 'Start exploring' }).click();
  await expect(a).toHaveURL(/\/home$/);
  await expect(a.getByRole('link', { name: /Rewards/ })).toContainText('110 pts');

  // ── 2. Observer B has the campus map open, and the area A is about to report ──
  await signInByApi(observerCtx, `ben${run}@connect.hku.hk`, 'Ben');
  const bMap = await observerCtx.newPage();
  watchErrors(bMap, 'observer map', errors);
  await bMap.goto('/campus');
  const reportsLine = bMap.locator('.campus-reports');
  await expect(reportsLine).toContainText(/\d+ reports? in the last 30 min/);
  const reportsBefore = Number(/\d+/.exec(await reportsLine.innerText())?.[0]);

  const bFloor = await observerCtx.newPage();
  watchErrors(bFloor, 'observer floor', errors);
  await bFloor.goto('/campus/b/chi-wah?floor=chi-wah-3f');
  const areaOnPlan = bFloor.getByRole('link', { name: /^Window seats: \d/ }).first();
  await expect(areaOnPlan).toHaveAccessibleName(/typical for this time/);
  await expect(areaOnPlan).not.toHaveAccessibleName(/5 Full/);

  // ── 3. A: Campus -> building -> area -> Report this area -> level 5 ──
  await a.getByRole('link', { name: /Campus Explorer/ }).click();
  await a.getByRole('link', { name: /^Chi Wah Learning Commons: \d/ }).click();
  await a.getByRole('tab', { name: '3/F' }).click();
  await a.getByRole('link', { name: /^Window seats: \d/ }).first().click();
  await expect(a).toHaveURL(new RegExp(`/campus/area/${AREA}$`));
  await expect(a.getByText('Typical for this time · no recent reports')).toBeVisible();
  await a.getByRole('link', { name: 'Report this area' }).click();
  await expect(a).toHaveURL(new RegExp(`/report/${AREA}$`));
  await a.getByRole('group', { name: 'How crowded is it?' }).getByText('Full', { exact: true }).click();
  await a.getByRole('group', { name: 'How noisy is it?' }).getByText('Loud', { exact: true }).click();
  await a.getByRole('button', { name: 'Submit report · +10 pts' }).click();

  await expect(a).toHaveURL(new RegExp(`/report/${AREA}/done$`));
  await expect(a.getByRole('heading', { name: 'Report submitted' })).toBeVisible();
  await expect(a.getByText('+10 points')).toBeVisible();
  await expect(a.locator('.report-points__balance')).toContainText('120 pts');
  await expect(a.locator('.report-now .ui-crowd')).toHaveText(/5\s*Full/);

  // ── 4. B sees it without reloading: the floor plan turns to 5 Full and the map counts one more report ──
  await expect(areaOnPlan).toHaveAccessibleName(/^Window seats: 5 Full$/, LIVE);
  await expect(reportsLine).toContainText(`${reportsBefore + 1} reports in the last 30 min`, LIVE);

  // ── 5. A redeems the café voucher: 120 - 100 = 20 pts, and it is in the Wallet ──
  await a.getByRole('link', { name: 'Redeem rewards' }).click();
  await expect(a.getByRole('region', { name: 'Points balance' })).toContainText('120 pts');
  await a.getByRole('link', { name: /Café voucher/ }).click();
  await a.getByRole('button', { name: 'Redeem for 100 pts' }).click();
  await expect(a.getByRole('heading', { name: 'Reward redeemed' })).toBeVisible();
  await expect(a.getByText('New balance: 20 pts')).toBeVisible();
  const code = (await a.locator('.rewards-voucher__code').innerText()).trim();
  expect(code).toMatch(/^UNIGO-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  await a.getByRole('link', { name: 'Done' }).click();
  await expect(a.getByRole('region', { name: 'Points balance' })).toContainText('20 pts');
  await a.getByRole('button', { name: 'Back' }).click(); // Rewards -> Home
  await expect(a.getByRole('link', { name: /Wallet/ })).toContainText('1 active');
  await a.getByRole('link', { name: /Wallet/ }).click();
  await a.getByRole('link', { name: /Café voucher HK\$20/ }).click();
  await expect(a.getByRole('heading', { name: 'Show to staff' })).toBeVisible();
  await expect(a.getByRole('img', { name: 'QR code for staff to scan' })).toBeVisible();
  await expect(a.locator('.wallet-pass__code')).toHaveText(code);

  // ── 6. Staff: PIN, type the code, confirm ──
  const staff = await staffCtx.newPage();
  watchErrors(staff, 'staff', errors);
  await staff.goto('/staff');
  await staff.getByLabel('Staff PIN').fill(STAFF_PIN);
  await staff.getByLabel('Coupon or voucher code').fill(code.toLowerCase());
  await staff.getByRole('button', { name: 'Look up code' }).click();
  await expect(staff.getByRole('heading', { name: 'Café voucher HK$20' })).toBeVisible();
  await expect(staff.locator('.staff-item')).toContainText('Amy');
  await staff.getByRole('button', { name: 'Confirm redemption' }).click();
  await expect(staff.locator('.staff-banner--success')).toContainText('Redeemed');

  // ── 7. A's pass flips to Used without a reload ──
  await expect(a.locator('.wallet-pass__status-title')).toHaveText('Used', LIVE);
  await expect(a.getByRole('img', { name: 'QR code for staff to scan' })).toHaveCount(0);

  // ── 8. A: Beyond Campus, change the starting point, claim an offer, see it in the Wallet ──
  await a.getByRole('link', { name: 'Back to Wallet' }).click();
  await a.getByRole('button', { name: 'Back' }).click(); // Wallet -> Home
  await a.getByRole('link', { name: /Beyond Campus/ }).click();
  await expect(a.getByRole('button', { name: /Starting point: HKU MTR Exit B1/ })).toBeVisible();
  const firstWalk = a.locator('.beyond-card__facts span:last-child').first();
  const walkFromMtr = await firstWalk.innerText();
  await a.getByRole('button', { name: /Starting point/ }).click();
  await a.getByRole('dialog', { name: 'Starting point' }).getByRole('button', { name: 'Main Library' }).click();
  await expect(a.getByRole('button', { name: /Starting point: Main Library/ })).toBeVisible();
  await expect(firstWalk).not.toHaveText(walkFromMtr);

  await a.getByRole('link', { name: 'Student offer: 10% off lunch' }).click();
  await expect(a.getByRole('heading', { name: '10% off weekday lunch' })).toBeVisible();
  await a.getByRole('button', { name: 'Claim offer · free' }).click();
  const saved = a.getByRole('dialog', { name: 'Coupon saved to Wallet' });
  await saved.getByRole('link', { name: 'View in Wallet' }).click();
  await expect(a).toHaveURL(/\/wallet\/.+/);
  await expect(a.getByRole('heading', { name: '10% off weekday lunch' })).toBeVisible();
  await a.getByRole('button', { name: 'Back' }).click(); // pass -> Wallet
  await expect(a).toHaveURL(/\/wallet$/);
  const walletLists = a.locator('.wallet__list');
  await expect(walletLists.first()).toContainText('10% off weekday lunch'); // Active
  await expect(walletLists.last()).toContainText('Café voucher HK$20'); // Used & expired

  // ── 9. A guest sees the locked state on Report and Wallet ──
  await signInByApi(guestCtx, `gus${run}@gmail.com`, 'Gus');
  const guest = await guestCtx.newPage();
  watchErrors(guest, 'guest', errors);
  for (const path of ['/report', '/wallet']) {
    await guest.goto(path);
    await expect(guest.getByRole('heading', { name: 'Verify your HKU email to unlock' })).toBeVisible();
  }
  await guest.goto('/home');
  await expect(guest.getByRole('link', { name: /Campus Explorer/ })).toBeVisible();

  // ── 10. /demo: a full reset signs everyone out ──
  await bMap.goto('/demo');
  await bMap.getByRole('button', { name: 'Reset demo data' }).click();
  const confirm = bMap.getByRole('dialog', { name: 'Reset demo data?' });
  await confirm.getByRole('checkbox', { name: /Keep accounts signed in/ }).uncheck();
  await confirm.getByRole('button', { name: 'Reset now' }).click();
  await expect(confirm).toHaveCount(0);

  for (const page of [a, bFloor, guest]) {
    await expect(page.getByRole('link', { name: 'Get started' })).toBeVisible(LIVE);
    await expect(page).toHaveURL(/\/$/);
  }
  const info = (await (await studentCtx.request.get('/api/demo/info')).json()) as { counts: { users: number; walletItems: number } };
  expect(info.counts).toMatchObject({ users: 0, walletItems: 0 });

  // A 401 from a screen that was refetching at the moment of the reset is expected; nothing else is.
  expect(errors.filter((e) => !e.includes('401'))).toEqual([]);

  for (const context of [studentCtx, observerCtx, staffCtx, guestCtx]) await context.close();
});
