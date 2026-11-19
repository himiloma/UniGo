import { expect, test, type Page } from '@playwright/test';

// Rewards -> Wallet -> Staff, end to end, plus the guest lock.
// Set SHOTS=<dir> to also save a screenshot of every screen at 402px and 360px wide.
const SHOTS = process.env.SHOTS;
const stamp = Date.now().toString().slice(-7);
const STAFF_PIN = '2580';

async function signIn(page: Page, email: string, name: string) {
  await page.goto('/signin');
  if (!/hku\.hk$/.test(email)) await page.getByRole('button', { name: 'Use another email' }).click();
  await page.getByLabel(/email/i).fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Use this code' }).click();
  await page.getByRole('button', { name: 'Verify email' }).click();
  await page.getByLabel('Display name').fill(name);
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await expect(page).toHaveURL(/\/home$/);
}

/** Every screen must fit the phone widths we support; optionally keep a picture of it. */
async function check(page: Page, name: string) {
  for (const width of [402, 360]) {
    await page.setViewportSize({ width, height: 874 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${name} overflows at ${width}px`).toBeLessThanOrEqual(0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 402, height: 874 });
}

async function staffUnlock(page: Page) {
  await expect(page.getByRole('heading', { name: 'UniGo for staff' })).toBeVisible();
  await page.getByLabel('Staff PIN').fill(STAFF_PIN);
}

test('student redeems a reward, staff marks it used, the pass flips live', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    // Expected API refusals (wrong PIN, unknown code) are logged by the browser as failed resources.
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  await signIn(page, `r${stamp}@connect.hku.hk`, 'Rewards Tester');

  // Empty wallet points at the two ways to fill it.
  await page.getByRole('link', { name: /Wallet/ }).click();
  await expect(page.getByRole('heading', { name: 'Your wallet is empty' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Beyond Campus' })).toBeVisible();
  await check(page, '01-wallet-empty');
  await page.getByRole('link', { name: 'Rewards' }).click();

  // Rewards list: live balance, progress, an unaffordable reward.
  await expect(page.getByRole('region', { name: 'Points balance' })).toContainText('110 pts');
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', /190 pts to Bookstore voucher/);
  await expect(page.getByRole('link', { name: /Bookstore voucher/ })).toContainText('Need 190 more pts');
  await check(page, '02-rewards');

  // Unaffordable detail: disabled button, no failure screen.
  await page.getByRole('link', { name: /Bookstore voucher/ }).click();
  await expect(page.getByRole('button', { name: 'Need 190 more pts' })).toBeDisabled();
  await check(page, '03-reward-insufficient');
  await page.getByRole('button', { name: 'Back' }).click();

  // Redeem the café voucher.
  await page.getByRole('link', { name: /Café voucher/ }).click();
  await expect(page.getByText('Balance after')).toBeVisible();
  await expect(page.locator('.rewards-summary')).toContainText('10 pts');
  await check(page, '04-reward-detail');
  await page.getByRole('button', { name: 'Redeem for 100 pts' }).click();
  await expect(page.getByRole('heading', { name: 'Reward redeemed' })).toBeVisible();
  const code = (await page.locator('.rewards-voucher__code').innerText()).trim();
  expect(code).toMatch(/^UNIGO-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  await check(page, '05-reward-redeemed');

  // The pass shows a real QR and the code.
  await page.getByRole('link', { name: 'View in Wallet' }).click();
  await expect(page.getByRole('heading', { name: 'Show to staff' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'QR code for staff to scan' })).toBeVisible();
  await expect(page.locator('.wallet-pass__code')).toHaveText(code);
  await check(page, '06-pass-active');

  // Back cannot return to a Confirm button: the result replaced the detail screen.
  await page.goBack();
  await expect(page.getByRole('button', { name: /Redeem for/ })).toHaveCount(0);
  await page.goForward();
  await expect(page.locator('.wallet-pass__code')).toHaveText(code);

  // Staff: wrong PIN, right PIN, the scanned code is looked up, confirm.
  const staff = await context.newPage();
  await staff.goto(`/staff?code=${code}`);
  await check(staff, '07-staff-pin');
  await staff.getByLabel('Staff PIN').fill('0000');
  await expect(staff.getByRole('alert')).toContainText('not right');
  await staffUnlock(staff);
  await expect(staff.getByRole('heading', { name: 'Café voucher HK$20' })).toBeVisible();
  await expect(staff.locator('.staff-item')).toContainText('Rewards Tester');
  await check(staff, '08-staff-preview');
  await staff.getByRole('button', { name: 'Confirm redemption' }).click();
  await expect(staff.locator('.staff-banner--success')).toContainText('Redeemed');
  await check(staff, '09-staff-redeemed');

  // The student's pass flips without a reload.
  await expect(page.locator('.wallet-pass__status-title')).toHaveText('Used', { timeout: 8000 });
  await expect(page.locator('.wallet-pass__status-when')).toContainText(/^Used Today/);
  await check(page, '10-pass-used');

  // Staff: the same code again, then a code that does not exist.
  await staff.getByRole('button', { name: 'Redeem another code' }).click();
  await check(staff, '11-staff-code');
  await staff.getByLabel('Coupon or voucher code').fill(code.toLowerCase().replace(/-/g, ''));
  await staff.getByRole('button', { name: 'Look up code' }).click();
  await expect(staff.getByRole('alert')).toContainText('Already used at');
  await check(staff, '12-staff-already-used');
  await staff.getByRole('button', { name: 'Redeem another code' }).click();
  await staff.getByLabel('Coupon or voucher code').fill('UNIGO-NOPE-NOPE');
  await staff.getByRole('button', { name: 'Look up code' }).click();
  await expect(staff.getByRole('alert')).toContainText('No coupon or voucher with that code');
  await check(staff, '13-staff-invalid');

  // The PIN is remembered for the tab; Lock forgets it.
  await staff.reload();
  await expect(staff.getByLabel('Coupon or voucher code')).toBeVisible();
  await staff.getByRole('button', { name: 'Lock' }).click();
  await expect(staff.getByLabel('Staff PIN')).toBeVisible();

  // A claimed offer becomes a coupon in the same wallet; using it earns +5.
  const offers = await (await page.request.get('/api/offers')).json();
  const claim = await (await page.request.post(`/api/offers/${offers.offers[0].id}/claim`)).json();
  await page.goto('/wallet');
  await expect(page.getByRole('heading', { name: 'Active' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Used & expired' })).toBeVisible();
  await expect(page.locator('.wallet-card')).toHaveCount(2);
  await expect(page.locator('.wallet-card').first()).toContainText('Coupon');
  await expect(page.locator('.wallet-card.is-past')).toContainText('Voucher');
  await check(page, '14-wallet');
  await page.locator('.wallet-card').first().click();
  await expect(page.getByText('+5 pts')).toBeVisible();
  await check(page, '15-pass-coupon');
  await staff.goto(`/staff?code=${claim.item.code}`);
  await staffUnlock(staff);
  await staff.getByRole('button', { name: 'Confirm redemption' }).click();
  await expect(staff.locator('.staff-banner--success')).toContainText('Redeemed');
  await expect(page.getByText('+5 pts added to your balance')).toBeVisible({ timeout: 8000 });
  await check(page, '16-pass-coupon-used');
  await staff.close();

  // Weekly limit and the new balance (110 - 100 + 5).
  await page.goto('/rewards');
  await expect(page.getByRole('region', { name: 'Points balance' })).toContainText('15 pts');
  await expect(page.getByRole('link', { name: /Café voucher/ })).toContainText('Available again');
  await check(page, '17-rewards-after');
  await page.getByRole('link', { name: /Café voucher/ }).click();
  await expect(page.getByRole('button', { name: /Available again/ })).toBeDisabled();
  await check(page, '18-reward-limit');

  expect(errors).toEqual([]);
});

test('a guest sees the locked state on Rewards and Wallet', async ({ page }) => {
  await signIn(page, `g${stamp}@gmail.com`, 'Guest Tester');
  for (const path of ['/rewards', '/wallet', '/rewards/cafe-voucher-20']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Verify your HKU email to unlock' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Redeem/ })).toHaveCount(0);
  }
  await check(page, '19-guest-locked');
  const res = await page.request.post('/api/rewards/cafe-voucher-20/redeem');
  expect(res.status()).toBe(403);
});
