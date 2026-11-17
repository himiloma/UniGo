// Shared by the specs: accounts, the manual sign-in switch, console watching.
import { expect, type BrowserContext, type Page } from '@playwright/test';

export const LOCKED = 'Verify your HKU email to unlock';
export const STAFF_PIN = '2580';
/** Two live polls (2.5 s each) plus a refetch. */
export const LIVE = { timeout: 8000 };
export const unique = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

/**
 * A visitor is normally signed in automatically on a fresh demo account (src/web/session.tsx).
 * This sets the switch that Sign out sets, so the context shows Welcome and the email + code flow instead.
 */
export async function manualSignIn(context: BrowserContext) {
  await context.addInitScript(() => localStorage.setItem('unigo.manualSignIn', '1'));
}

/** Sign a context in through the API (demo mode returns the code); its pages share the cookie. */
export async function signIn(target: Page | BrowserContext, email: string, name = 'Tester') {
  const request = target.request;
  const requested = await request.post('/api/auth/request-code', { data: { email } });
  const { demoCode } = (await requested.json()) as { demoCode: string };
  expect((await request.post('/api/auth/verify', { data: { email, code: demoCode } })).ok()).toBeTruthy();
  expect((await request.patch('/api/me', { data: { displayName: name } })).ok()).toBeTruthy();
}

/** Walk through Welcome's sign-in screens (the context must be in manual sign-in mode). */
export async function signInOnScreen(page: Page, email: string, name: string) {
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

/** Collect console errors and uncaught exceptions of a page. Failed API calls the test provokes are skipped. */
export function watchErrors(page: Page, who: string, errors: string[]) {
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) errors.push(`${who}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`${who}: ${err.message}`));
}

export const balanceOf = async (target: Page | BrowserContext) =>
  ((await (await target.request.get('/api/live')).json()) as { balance: number }).balance;
