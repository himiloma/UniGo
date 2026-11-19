import { expect, test } from '@playwright/test';

// When the server ends the session behind the app's back (demo reset, expiry, sign-out in another
// tab), the live poll notices and the app returns to Welcome instead of showing a stale Home.
test('a session ended on the server sends the app back to Welcome', async ({ page }) => {
  await page.goto('/signin');
  await page.getByLabel('HKU email').fill(`s${Date.now().toString().slice(-7)}@hku.hk`);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Use this code' }).click();
  await page.getByRole('button', { name: 'Verify email' }).click();
  await page.getByLabel('Display name').fill('Tester');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await expect(page).toHaveURL(/\/home$/);

  const res = await page.request.post('/api/auth/signout');
  expect(res.ok()).toBeTruthy();

  await expect(page.getByRole('link', { name: 'Get started' })).toBeVisible({ timeout: 8000 });
  await expect(page).toHaveURL(/\/$/);
});
