import { expect, test } from '@playwright/test';
import { LOCKED, balanceOf, manualSignIn, watchErrors } from './helpers';

// Unique address per run so the test also passes against a database that already has accounts.
const stamp = Date.now().toString().slice(-7);

test('a fresh visitor lands on Home with 110 points without signing in; Sign out then shows Welcome', async ({ page }) => {
  const errors: string[] = [];
  watchErrors(page, 'visitor', errors);
  await page.goto('/');
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByText('Campus Explorer')).toBeVisible();

  const { user } = (await (await page.request.get('/api/me')).json()) as { user: { displayName: string; role: string; email: string } };
  expect(user).toMatchObject({ displayName: 'Student', role: 'hku' });
  expect(user.email).toMatch(/^demo-[0-9a-f]{8}@connect\.hku\.hk$/);
  expect(await balanceOf(page)).toBe(110);

  // Home shows no points and no footer links; the balance is on Rewards.
  await expect(page.getByRole('main')).not.toContainText('pts');
  await expect(page.getByRole('link', { name: 'Pair devices' })).toHaveCount(0);
  await page.getByRole('link', { name: /Rewards/ }).click();
  await expect(page.getByRole('region', { name: 'Points balance' })).toContainText('110 pts');
  await page.getByRole('button', { name: 'Back' }).click();

  // A reload keeps the same account.
  await page.reload();
  await expect(page).toHaveURL(/\/home$/);
  expect(((await (await page.request.get('/api/me')).json()) as { user: { email: string } }).user.email).toBe(user.email);

  // Profile: the account, and the links to the pages that have no prototype frame.
  await page.getByRole('link', { name: 'Open profile' }).click();
  await expect(page.getByRole('heading', { name: 'Student' })).toBeVisible();
  await expect(page.getByText('HKU member')).toBeVisible();
  await expect(page.getByText(user.email)).toBeVisible();
  await expect(page.getByText('Not added')).toBeVisible();
  const more = page.getByRole('navigation', { name: 'More' });
  await expect(more.getByRole('link', { name: 'Pair devices' })).toHaveAttribute('href', '/pair');
  await expect(more.getByRole('link', { name: 'Demo tools' })).toHaveAttribute('href', '/demo');
  await expect(more.getByRole('link', { name: 'About UniGo' })).toHaveAttribute('href', '/about');

  // Sign out shows Welcome, and Welcome stays (no new automatic account) after a reload.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Get started' })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: /Find your place/ })).toBeVisible();
  expect(((await (await page.request.get('/api/me')).json()) as { user: unknown }).user).toBeNull();
  await page.goto('/home');
  await expect(page.getByRole('link', { name: 'Get started' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('HKU student signs in with the simulated code and reaches Home', async ({ page, context }) => {
  await manualSignIn(context);
  const email = `s${stamp}@connect.hku.hk`;
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Find your place/ })).toBeVisible();
  // Welcome has one action and no footer links.
  await expect(page.getByRole('link')).toHaveCount(1);
  await page.getByRole('link', { name: 'Get started' }).click();

  // The HKU field refuses other addresses.
  await page.getByLabel('HKU email').fill('someone@gmail.com');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert')).toContainText('@connect.hku.hk');
  await page.getByLabel('HKU email').fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();

  const mail = page.getByRole('region', { name: 'Simulated email' });
  await expect(mail).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  const verify = page.getByRole('button', { name: 'Verify email' });
  await expect(verify).toBeDisabled();

  // A wrong code is rejected inline.
  const code = (await mail.locator('.auth-mail__code').innerText()).trim();
  await page.getByLabel('Verification code').fill(code === '000000' ? '111111' : '000000');
  await verify.click();
  await expect(page.getByRole('alert')).toContainText("doesn't match");

  await mail.getByRole('button', { name: 'Use this code' }).click();
  await verify.click();

  // Setup: a name is required, the birthday is optional but must be a real date.
  await expect(page).toHaveURL(/\/setup$/);
  const start = page.getByRole('button', { name: 'Start exploring' });
  await expect(start).toBeDisabled();
  await expect(page.getByLabel('Verified email')).toHaveValue(email);
  await page.getByLabel('Display name').fill('Amy');
  await page.getByLabel('Birthday (Optional)').fill('3102');
  await start.click();
  await expect(page.getByRole('alert')).toContainText('Enter your birthday as day and month');
  await page.getByLabel('Birthday (Optional)').fill('0512');
  await expect(page.getByLabel('Birthday (Optional)')).toHaveValue('05 / 12');
  await start.click();

  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByText('Campus Explorer')).toBeVisible();
  expect(await balanceOf(page)).toBe(110);

  await page.getByRole('link', { name: 'Open profile' }).click();
  await expect(page.getByRole('heading', { name: 'Amy' })).toBeVisible();
  await expect(page.getByText('HKU member')).toBeVisible();
  await expect(page.getByText('5 December')).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Get started' })).toBeVisible();
});

test('a non-HKU email becomes a guest and sees the locked state', async ({ page, context }) => {
  await manualSignIn(context);
  await page.goto('/signin');
  await page.getByRole('button', { name: 'Use another email' }).click();
  await page.getByLabel('Email address').fill(`guest${Date.now()}@example.com`);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Use this code' }).click();
  await page.getByRole('button', { name: 'Verify email' }).click();
  await page.getByLabel('Display name').fill('Guest');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await expect(page).toHaveURL(/\/home$/);
  expect(await balanceOf(page)).toBe(0);

  await page.getByRole('link', { name: 'Open profile' }).click();
  await expect(page.getByText('Guest account')).toBeVisible();

  for (const path of ['/wallet', '/report', '/rewards']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: LOCKED })).toBeVisible();
  }

  // The locked state's button signs the guest out and opens the HKU sign-in.
  await page.getByRole('button', { name: 'Sign in with HKU email' }).click();
  await expect(page).toHaveURL(/\/signin$/);
  await expect(page.getByLabel('HKU email')).toBeVisible();
});
