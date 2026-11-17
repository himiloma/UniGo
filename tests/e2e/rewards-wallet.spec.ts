import { expect, test, type Page } from '@playwright/test';
import { LIVE, LOCKED, STAFF_PIN, balanceOf, signIn, watchErrors } from './helpers';

// Rewards -> Wallet -> Staff, end to end, plus the refusal screens and the guest lock.
// Set SHOTS=<dir> to also save a screenshot of every screen at 402px and 360px wide.
const SHOTS = process.env.SHOTS;
const stamp = Date.now().toString().slice(-7);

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
  watchErrors(page, 'student', errors);

  await signIn(page, `r${stamp}@connect.hku.hk`, 'Rewards Tester');
  await page.goto('/home');

  // Empty wallet points at the two ways to fill it.
  await page.getByRole('link', { name: /Wallet/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'My Wallet' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'UniGo points' })).toContainText('110');
  await expect(page.getByRole('region', { name: 'UniGo points' })).toContainText('0 active coupons');
  await expect(page.getByText(/^No active coupons\./)).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Beyond Campus' })).toHaveAttribute('href', '/beyond');
  await check(page, '01-wallet-empty');
  await page.getByRole('main').getByRole('link', { name: 'Rewards' }).click();

  // Rewards list: live balance, progress, categories, an unaffordable reward.
  await expect(page.getByRole('heading', { level: 1, name: 'Rewards' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Points balance' })).toContainText('110 pts');
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', /190 pts to Bookstore voucher/);
  await expect(page.getByRole('link', { name: /Bookstore voucher/ })).toContainText('Need 190 more pts');
  const rows = page.locator('.rewards-row');
  await expect(rows).toHaveCount(4);
  const categories = page.getByRole('group', { name: 'Filter by category' });
  await categories.getByRole('button', { name: 'Printing' }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Printing credit HK$10');
  await categories.getByRole('button', { name: 'All' }).click();
  await expect(rows).toHaveCount(4);
  await check(page, '02-rewards');

  // Too few points: the button is still there, and the server's refusal becomes "Unable to redeem".
  await page.getByRole('link', { name: /Bookstore voucher/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Reward Details' })).toBeVisible();
  await expect(page.getByText('Not enough points')).toBeVisible();
  await check(page, '03-reward-insufficient');
  await page.getByRole('button', { name: 'Confirm redemption · 300 pts' }).click();
  await expect(page).toHaveURL(/\/rewards\/bookstore-voucher-50\?failed=points$/);
  await expect(page.getByRole('heading', { name: 'Unable to redeem' })).toBeVisible();
  await expect(page.getByText('You don’t have enough points for Bookstore voucher HK$50.')).toBeVisible();
  await expect(page.locator('.report-rows')).toContainText(/Required300 pts.*Your balance110 pts.*Still needed190 pts/s);
  await expect(page.getByText('Tip: each accepted report earns 10 points.')).toBeVisible();
  expect(await balanceOf(page)).toBe(110);
  await check(page, '04-reward-unable');
  await page.getByRole('link', { name: 'Choose another reward' }).click();
  await expect(page).toHaveURL(/\/rewards$/);

  // Redeem the café voucher.
  await page.getByRole('link', { name: /Café voucher/ }).click();
  await expect(page.locator('.report-rows')).toContainText(/Balance after10 pts/);
  await check(page, '05-reward-detail');
  await page.getByRole('button', { name: 'Confirm redemption · 100 pts' }).click();
  await expect(page.getByRole('heading', { name: 'Reward redeemed' })).toBeVisible();
  await expect(page.locator('.report-rows')).toContainText(/Points used−100 pts.*New balance10 pts/s);
  const code = (await page.locator('.rewards-voucher__code').innerText()).trim();
  expect(code).toMatch(/^UNIGO-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  await check(page, '06-reward-redeemed');

  // The pass shows a real QR and the code.
  await page.getByRole('main').getByRole('link', { name: 'Wallet' }).click();
  await expect(page).toHaveURL(/\/wallet\/.+/);
  await expect(page.getByRole('heading', { name: 'Show to staff' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'QR code for staff to scan' })).toBeVisible();
  await expect(page.locator('.wallet-pass__code')).toHaveText(code);
  const simulate = page.getByRole('link', { name: 'Simulate staff scan' });
  await expect(simulate).toHaveAttribute('href', new RegExp(`/staff\\?code=${code}$`));
  await expect(simulate).toHaveAttribute('target', '_blank');
  await check(page, '07-pass-active');

  // Back cannot return to a Confirm button: the result replaced the detail screen.
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Reward redeemed' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Confirm redemption/ })).toHaveCount(0);
  await page.goForward();
  await expect(page.locator('.wallet-pass__code')).toHaveText(code);

  // Staff ("Simulate staff scan" opens this page in a new tab): wrong PIN, right PIN, confirm.
  const [staff] = await Promise.all([context.waitForEvent('page'), simulate.click()]);
  watchErrors(staff, 'staff', errors);
  await expect(staff).toHaveURL(new RegExp(`/staff\\?code=${code}$`));
  await check(staff, '08-staff-pin');
  await staff.getByLabel('Staff PIN').fill('0000');
  await expect(staff.getByRole('alert')).toContainText('not right');
  await staffUnlock(staff);
  await expect(staff.getByRole('heading', { name: 'Café voucher HK$20' })).toBeVisible();
  await expect(staff.locator('.staff-item')).toContainText('Rewards Tester');
  await check(staff, '09-staff-preview');
  await staff.getByRole('button', { name: 'Confirm redemption' }).click();
  await expect(staff.locator('.staff-banner--success')).toContainText('Redeemed');
  await check(staff, '10-staff-redeemed');

  // The student's pass flips to the receipt without a reload.
  await expect(page.getByRole('heading', { level: 1, name: 'Voucher redeemed' })).toBeVisible(LIVE);
  await expect(page.getByRole('img', { name: 'QR code for staff to scan' })).toHaveCount(0);
  await expect(page.locator('.wallet-receipt')).toContainText(`Code${code}`);
  await expect(page.locator('.wallet-receipt')).not.toContainText('Points earned');
  await check(page, '11-pass-used');

  // Staff: the same code again, then a code that does not exist.
  await staff.getByRole('button', { name: 'Redeem another code' }).click();
  await check(staff, '12-staff-code');
  await staff.getByLabel('Coupon or voucher code').fill(code.toLowerCase().replace(/-/g, ''));
  await staff.getByRole('button', { name: 'Look up code' }).click();
  await expect(staff.getByRole('alert')).toContainText('Already used at');
  await check(staff, '13-staff-already-used');
  await staff.getByRole('button', { name: 'Redeem another code' }).click();
  await staff.getByLabel('Coupon or voucher code').fill('UNIGO-NOPE-NOPE');
  await staff.getByRole('button', { name: 'Look up code' }).click();
  await expect(staff.getByRole('alert')).toContainText('No coupon or voucher with that code');
  await check(staff, '14-staff-invalid');

  // The PIN is remembered for the tab; Lock forgets it.
  await staff.reload();
  await expect(staff.getByLabel('Coupon or voucher code')).toBeVisible();
  await staff.getByRole('button', { name: 'Lock' }).click();
  await expect(staff.getByLabel('Staff PIN')).toBeVisible();

  // A claimed offer becomes a coupon in the same wallet; using it earns +20.
  const offers = (await (await page.request.get('/api/offers')).json()) as { offers: Array<{ id: string; title: string; placeName: string }> };
  const offer = offers.offers[0]!;
  const claim = (await (await page.request.post(`/api/offers/${offer.id}/claim`)).json()) as { item: { code: string } };
  await page.getByRole('link', { name: 'Back to Wallet' }).click();
  await expect(page).toHaveURL(/\/wallet$/);
  await expect(page.getByRole('heading', { name: 'Active' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Used & expired' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'UniGo points' })).toContainText('1 active coupon');
  await expect(page.locator('.wallet-card')).toHaveCount(2);
  await expect(page.locator('.wallet-card').first()).toContainText(offer.placeName);
  await expect(page.locator('.wallet-card').first()).toContainText(/Valid until .*Use$/s);
  await expect(page.locator('.wallet-card.is-past')).toContainText('Café voucher HK$20');
  await expect(page.locator('.wallet-card.is-past')).toContainText(/Used .*Used$/s);
  await check(page, '15-wallet');
  await page.locator('.wallet-card').first().click();
  await expect(page.getByRole('heading', { name: offer.title })).toBeVisible();
  await expect(page.getByText(/^Valid until \d+ \w+ \d{4}$/)).toBeVisible();
  await check(page, '16-pass-coupon');
  await staff.goto(`/staff?code=${claim.item.code}`);
  await staffUnlock(staff);
  await staff.getByRole('button', { name: 'Confirm redemption' }).click();
  await expect(staff.locator('.staff-banner--success')).toContainText('Redeemed');
  await expect(page.getByRole('heading', { level: 1, name: 'Coupon redeemed' })).toBeVisible(LIVE);
  await expect(page.locator('.wallet-receipt')).toContainText('Points earned+20');
  await check(page, '17-pass-coupon-used');
  await staff.close();
  await page.getByRole('link', { name: 'Back to Wallet' }).click();
  await expect(page.getByText('+20 points for using a coupon')).toBeVisible();
  await expect(page.getByRole('region', { name: 'UniGo points' })).toContainText('30'); // 110 - 100 + 20

  // Weekly limit: the row says when, and confirming anyway shows the refusal screen.
  await page.goto('/rewards');
  await expect(page.getByRole('region', { name: 'Points balance' })).toContainText('30 pts');
  await expect(page.getByRole('link', { name: /Café voucher/ })).toContainText('Available again');
  await check(page, '18-rewards-after');
  await page.getByRole('link', { name: /Café voucher/ }).click();
  await page.getByRole('button', { name: 'Confirm redemption · 100 pts' }).click();
  await expect(page).toHaveURL(/\?failed=limit$/);
  await expect(page.getByRole('heading', { name: 'Unable to redeem' })).toBeVisible();
  await expect(page.getByText('You already redeemed Café voucher HK$20 in the last 7 days.')).toBeVisible();
  await expect(page.locator('.report-rows')).toContainText(/LimitOnce every 7 days.*Available again\d+ \w+ \d{4}/s);
  await check(page, '19-reward-limit');
  await page.getByRole('link', { name: 'Done' }).click();
  await expect(page).toHaveURL(/\/home$/);
  expect(await balanceOf(page)).toBe(30);

  expect(errors).toEqual([]);
});

test('a guest sees the locked state on Rewards and Wallet', async ({ page }) => {
  await signIn(page, `g${stamp}@gmail.com`, 'Guest Tester');
  for (const path of ['/rewards', '/wallet', '/rewards/cafe-voucher-20']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: LOCKED })).toBeVisible();
    await expect(page.getByRole('button', { name: /Confirm redemption/ })).toHaveCount(0);
  }
  await check(page, '20-guest-locked');
  const res = await page.request.post('/api/rewards/cafe-voucher-20/redeem');
  expect(res.status()).toBe(403);
});
