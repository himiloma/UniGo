import { expect, test } from '@playwright/test';

// Unique address per run so the test also passes against a database that already has accounts.
const email = `s${Date.now().toString().slice(-7)}@connect.hku.hk`;

test('HKU student signs in with the simulated code and reaches Home', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Find your place/ })).toBeVisible();
  await page.getByRole('link', { name: 'Get started' }).click();

  await page.getByLabel('HKU email').fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();

  const mail = page.getByRole('region', { name: 'Simulated email' });
  await expect(mail).toBeVisible();
  const verify = page.getByRole('button', { name: 'Verify email' });
  await expect(verify).toBeDisabled();

  // A wrong code is rejected inline.
  const code = (await mail.locator('.auth-mail__code').innerText()).trim();
  await page.getByLabel('Verification code').fill(code === '000000' ? '111111' : '000000');
  await verify.click();
  await expect(page.getByRole('alert')).toContainText("doesn't match");

  await mail.getByRole('button', { name: 'Use this code' }).click();
  await verify.click();

  await page.getByLabel('Display name').fill('Student');
  await page.getByRole('button', { name: 'Start exploring' }).click();

  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByText('Campus Explorer')).toBeVisible();
  await expect(page.getByRole('link', { name: /Rewards/ })).toContainText('110 pts');

  await page.getByRole('link', { name: 'Open profile' }).click();
  await expect(page.getByText('HKU member')).toBeVisible();
  await expect(page.getByText('Welcome bonus')).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Get started' })).toBeVisible();
});

test('a non-HKU email becomes a guest and sees the locked state', async ({ page }) => {
  await page.goto('/signin');
  await page.getByRole('button', { name: 'Use another email' }).click();
  await page.getByLabel('Email address').fill(`guest${Date.now()}@example.com`);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Use this code' }).click();
  await page.getByRole('button', { name: 'Verify email' }).click();
  await page.getByLabel('Display name').fill('Guest');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await expect(page).toHaveURL(/\/home$/);

  await page.goto('/wallet');
  await expect(page.getByRole('heading', { name: 'Verify your HKU email to unlock' })).toBeVisible();
});
