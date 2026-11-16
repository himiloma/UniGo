import { expect, test, type Page } from '@playwright/test';

// Signs in through the API (demo mode returns the code) so each test starts on a fresh account.
async function signIn(page: Page, email: string) {
  const requested = await page.request.post('/api/auth/request-code', { data: { email } });
  const { demoCode } = await requested.json();
  expect((await page.request.post('/api/auth/verify', { data: { email, code: demoCode } })).ok()).toBeTruthy();
  expect((await page.request.patch('/api/me', { data: { displayName: 'Reporter' } })).ok()).toBeTruthy();
}

const crowd = (page: Page, word: string) => page.getByRole('group', { name: 'How crowded is it?' }).getByText(word, { exact: true });
const noise = (page: Page, word: string) => page.getByRole('group', { name: 'How noisy is it?' }).getByText(word, { exact: true });
const unique = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

test('HKU member reports an area, earns 10 points and cannot report it again straight away', async ({ page }) => {
  await signIn(page, `rep${unique()}@connect.hku.hk`);
  await page.goto('/home');
  await page.getByRole('link', { name: /Report & Earn/ }).click();

  await expect(page.getByText('Earn +10 points per report · up to 50 a day')).toBeVisible();
  await expect(page.getByText('0 of 50 earned today')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Near your starting point' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Main Library' })).toBeVisible();

  // Search narrows the list; nonsense shows the empty state.
  const search = page.getByLabel('Search areas');
  await search.fill('zzzz');
  await expect(page.getByRole('heading', { name: 'No areas match' })).toBeVisible();
  await search.fill('study room 3');
  await expect(page.getByRole('heading', { name: 'Near your starting point' })).toBeHidden();
  await page.getByRole('link', { name: /Study Room 3 · Zone F/ }).click();
  await expect(page).toHaveURL(/\/report\/chi-wah-1f-study-room-3$/);

  // Nothing is preselected; the button unlocks once crowd and noise are chosen.
  await expect(page.getByRole('heading', { name: 'Study Room 3 · Zone F' })).toBeVisible();
  const submit = page.getByRole('button', { name: 'Submit report · +10 pts' });
  await expect(submit).toBeDisabled();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await crowd(page, 'Busy').click();
  await expect(submit).toBeDisabled();
  await noise(page, 'Loud').click();
  await expect(page.getByRole('radio', { name: '4 Busy' })).toBeChecked();
  await page.getByLabel(/Note/).fill('Long queue at the counter');
  await submit.click();

  await expect(page).toHaveURL(/\/report\/chi-wah-1f-study-room-3\/done$/);
  await expect(page.getByRole('heading', { name: 'Report submitted' })).toBeVisible();
  await expect(page.getByText('+10 points')).toBeVisible();
  await expect(page.getByText('120 pts')).toBeVisible();
  await expect(page.getByText('10 of 50 points from reports today')).toBeVisible();
  await expect(page.getByText(/newest just now/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Redeem rewards' })).toHaveAttribute('href', '/rewards');
  await expect(page.getByRole('link', { name: 'Back to area' })).toHaveAttribute('href', '/campus/area/chi-wah-1f-study-room-3');

  // The result survives a reload.
  await page.reload();
  await expect(page.getByText('+10 points')).toBeVisible();

  // Same area again within 30 minutes: the form is replaced by the cooldown notice.
  await page.goto('/report/chi-wah-1f-study-room-3');
  await expect(page.getByText('You reported this area recently')).toBeVisible();
  await expect(page.getByRole('button', { name: /Submit report/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Report another area' }).click();
  await expect(page.getByRole('link', { name: /Study Room 3 · Zone F.*Reported recently/ }).first()).toBeVisible();
  await expect(page.getByText('10 of 50 earned today')).toBeVisible();
});

test('after 50 points in a day a report still counts but earns 0 points', async ({ page }) => {
  await signIn(page, `cap${unique()}@hku.hk`);
  const areas = ['main-library-1f-cafe', 'main-library-4f-reading-room', 'cpd-3f-lounge', 'knowles-2f-computer-lab', 'kk-leung-1f-study-lounge'];
  for (const areaId of areas) {
    const res = await page.request.post('/api/reports', { data: { areaId, level: 2, noise: 'quiet' } });
    expect(res.ok()).toBeTruthy();
  }

  await page.goto('/report/chi-wah-3f-quiet-zone');
  await expect(page.getByText('Daily points limit reached')).toBeVisible();
  await crowd(page, 'Light').click();
  await noise(page, 'Quiet').click();
  await page.getByRole('button', { name: 'Submit report', exact: true }).click();

  await expect(page).toHaveURL(/\/done$/);
  await expect(page.getByText('+0 points')).toBeVisible();
  await expect(page.getByText(/already earned today’s 50 points/)).toBeVisible();
  await expect(page.getByText('160 pts')).toBeVisible();
});

test('a guest sees the locked state instead of the report screens', async ({ page }) => {
  await signIn(page, `guest${unique()}@gmail.com`);
  await page.goto('/report');
  await expect(page.getByRole('heading', { name: 'Verify your HKU email to unlock' })).toBeVisible();
  await page.goto('/report/chi-wah-1f-study-room-3');
  await expect(page.getByRole('heading', { name: 'Verify your HKU email to unlock' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Submit report/ })).toHaveCount(0);
});
