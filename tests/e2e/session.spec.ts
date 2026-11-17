import { expect, test } from '@playwright/test';
import { LIVE, manualSignIn, signInOnScreen } from './helpers';

// When the server ends the session behind the app's back (demo reset, expiry, sign-out in another
// tab), the live poll notices and the app returns to Welcome instead of showing a stale Home.
test('a session ended on the server sends the app back to Welcome', async ({ page, context }) => {
  await manualSignIn(context);
  await signInOnScreen(page, `s${Date.now().toString().slice(-7)}@hku.hk`, 'Tester');

  const res = await page.request.post('/api/auth/signout');
  expect(res.ok()).toBeTruthy();

  await expect(page.getByRole('link', { name: 'Get started' })).toBeVisible(LIVE);
  await expect(page).toHaveURL(/\/$/);
});

// Without the manual switch there is no Welcome: the next load of any screen enters automatically again,
// on a fresh account, and stays on that screen.
test('an automatic visitor whose session ended gets a new account on the next load', async ({ page }) => {
  await page.goto('/rewards');
  await expect(page.getByRole('region', { name: 'Points balance' })).toContainText('110 pts');
  const before = ((await (await page.request.get('/api/me')).json()) as { user: { id: string } }).user.id;

  expect((await page.request.post('/api/auth/signout')).ok()).toBeTruthy();
  await page.reload();

  await expect(page).toHaveURL(/\/rewards$/);
  await expect(page.getByRole('region', { name: 'Points balance' })).toContainText('110 pts');
  const after = ((await (await page.request.get('/api/me')).json()) as { user: { id: string } }).user.id;
  expect(after).not.toBe(before);
});
