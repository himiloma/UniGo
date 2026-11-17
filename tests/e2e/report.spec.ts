import { expect, test, type Page } from '@playwright/test';
import { LOCKED, balanceOf, signIn, unique, watchErrors } from './helpers';

// Report & Earn: campus picture -> Chi Wah floor plan (tap an area, or steer the pointer with the
// trackpad) -> form -> result; the cooldown refusal, the daily cap and the guest lock.
const ROOM = 'chi-wah-1f-study-room-3';

const crowd = (page: Page, level: number) => page.getByRole('radiogroup', { name: 'CROWD LEVEL' }).locator('label').nth(level - 1);
const noise = (page: Page, word: string) => page.getByRole('radiogroup', { name: 'NOISE LEVEL' }).getByText(word, { exact: true });
const submit = (page: Page, points = 10) => page.getByRole('button', { name: `Submit report · +${points} pts` });
const readout = (page: Page) => page.locator('.report-readout');

test('HKU member taps an area on the floor plan, reports it, earns 10 points and is refused a second report', async ({ page }) => {
  const errors: string[] = [];
  watchErrors(page, 'reporter', errors);
  await signIn(page, `rep${unique()}@connect.hku.hk`, 'Reporter');
  await page.goto('/home');
  await page.getByRole('link', { name: /Report & Earn/ }).click();

  // The campus picture: only Chi Wah can be opened; the search finds it.
  await expect(page.getByRole('heading', { level: 1, name: 'Report Conditions' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tap a building to report' })).toBeVisible();
  await expect(page.getByText('Earn +10 points for every accepted report')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Map of the HKU Main Campus' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link')).toHaveCount(2); // the pin and the row in the sheet
  const search = page.getByRole('searchbox', { name: 'Search buildings on campus' });
  await search.fill('zzzz');
  await expect(page.getByText('No building to report matches “zzzz”.')).toBeVisible();
  await search.fill('chi wah');
  await expect(page.locator('.report-search__result')).toHaveAttribute('href', '/report/b/chi-wah');
  await search.fill('');
  await page.getByTestId('report-pin-chi-wah').click();

  // Pinpoint: nothing chosen yet.
  await expect(page).toHaveURL(/\/report\/b\/chi-wah$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Chi Wah Learning Commons' })).toBeVisible();
  const floors = page.getByRole('group', { name: 'Floor' });
  await expect(floors.getByRole('button', { name: '1/F' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Confirm location' })).toBeDisabled();
  await expect(page.getByRole('list', { name: 'Areas on 1/F' }).getByRole('button')).toHaveCount(7);
  await expect(page.getByTestId('report-trackpad')).toBeVisible();

  // Tapping an area selects it (no navigation) and unlocks the button.
  await page.getByTestId(`report-area-${ROOM}`).click();
  await expect(page).toHaveURL(new RegExp(`/report/b/chi-wah\\?floor=chi-wah-1f&area=${ROOM}$`));
  await expect(readout(page)).toContainText('Study Room 3 · Zone F');
  await expect(readout(page)).toContainText('Selected');
  await expect(page.getByText('Snapped to Study Room 3')).toBeVisible();
  await expect(page.getByTestId(`report-area-${ROOM}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: 'Report Study Room 3' })).toBeVisible();

  // Another floor clears the choice; its areas are tappable too.
  await floors.getByRole('button', { name: '2/F' }).click();
  await expect(page).toHaveURL(/\/report\/b\/chi-wah\?floor=chi-wah-2f$/);
  await expect(page.getByRole('button', { name: 'Confirm location' })).toBeDisabled();
  await page.getByTestId('report-area-chi-wah-2f-northwest-corner').click();
  await expect(page.getByRole('link', { name: 'Report Northwest corner' })).toBeVisible();
  await floors.getByRole('button', { name: '1/F' }).click();
  await page.getByTestId(`report-area-${ROOM}`).click();
  await page.getByRole('link', { name: 'Report Study Room 3' }).click();

  // Form: nothing is preselected; the button unlocks once crowd and noise are chosen.
  await expect(page).toHaveURL(new RegExp(`/report/${ROOM}$`));
  await expect(page.getByRole('heading', { name: 'Study Room 3' })).toBeVisible();
  await expect(page.getByText('Zone F · 1/F, Chi Wah Learning Commons')).toBeVisible();
  await expect(page.getByRole('radio', { name: '1 Almost empty' })).toBeAttached();
  await expect(page.getByRole('radio', { name: '5 Very busy' })).toBeAttached();
  await expect(submit(page)).toBeDisabled();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);

  // Back from the form returns to the plan with the area still selected.
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(new RegExp(`/report/b/chi-wah\\?floor=chi-wah-1f&area=${ROOM}$`));
  await page.getByRole('link', { name: 'Report Study Room 3' }).click();

  await crowd(page, 4).click();
  await expect(page.getByRole('radio', { name: '4 Busy' })).toBeChecked();
  await expect(page.getByText('4 · Busy')).toBeVisible();
  await expect(submit(page)).toBeDisabled();
  await noise(page, 'Loud').click();
  await page.getByLabel('FACILITY ISSUE (OPTIONAL)').fill('Long queue at the counter');
  await submit(page).click();

  await expect(page).toHaveURL(new RegExp(`/report/${ROOM}/done$`));
  await expect(page.getByRole('heading', { name: 'Report submitted' })).toBeVisible();
  await expect(page.getByText('+10 points')).toBeVisible();
  await expect(page.getByText('Earned for this report')).toBeVisible();
  await expect(page.locator('.report-points__balance')).toContainText('120 pts');
  await expect(page.getByText(/^You can redeem \d rewards? now$/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Redeem rewards' })).toHaveAttribute('href', '/rewards');
  await expect(page.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/home');

  // The result survives a reload.
  await page.reload();
  await expect(page.getByText('+10 points')).toBeVisible();

  // Same area again within 30 minutes: the server refuses and the "not accepted" screen explains why.
  await page.goto(`/report/${ROOM}`);
  await crowd(page, 2).click();
  await noise(page, 'Quiet').click();
  await submit(page).click();
  await expect(page).toHaveURL(new RegExp(`/report/${ROOM}\\?rejected=1$`));
  await expect(page.getByRole('heading', { name: 'Report not accepted' })).toBeVisible();
  await expect(page.getByText('We accept one report per area from each student every 30 minutes.')).toBeVisible();
  await expect(page.getByText(/You already reported Study Room 3 in the last 30 minutes\. You can report it again at \d{1,2}:\d\d [ap]m\./)).toBeVisible();
  expect(await balanceOf(page)).toBe(120);
  // It stays truthful after a reload, and "Revise report" returns to the form.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Report not accepted' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Done' })).toHaveAttribute('href', '/home');
  await page.getByRole('link', { name: 'Revise report' }).click();
  await expect(page).toHaveURL(new RegExp(`/report/${ROOM}$`));
  await expect(submit(page)).toBeDisabled();
  expect(errors).toEqual([]);
});

test('the trackpad steers the pointer: releasing over an area selects it, over a corridor clears it', async ({ page }) => {
  await signIn(page, `pad${unique()}@connect.hku.hk`, 'Reporter');
  await page.goto('/report/b/chi-wah?floor=chi-wah-2f');
  const pad = page.getByTestId('report-trackpad');
  const target = page.getByTestId('report-area-chi-wah-2f-open-seating');
  await expect(target).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm location' })).toBeDisabled();

  /** Drag inside the trackpad so that the pointer travels (dx, dy) pixels on the plan (gain 1.2). */
  const drag = async (dx: number, dy: number, during?: () => Promise<void>) => {
    const box = (await pad.boundingBox())!;
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + dx / 1.2, from.y + dy / 1.2, { steps: 12 });
    await during?.();
    await page.mouse.up();
  };
  /** Where the pointer's tip is on the page (the image is drawn 22px left of and 20px above it). */
  const tip = async () => {
    const box = (await page.locator('.report-plan__pointer').boundingBox())!;
    return { x: box.x + 22, y: box.y + 20 };
  };

  // Onto "Open seating": the readout follows while dragging, the loupe shows, release snaps to the area.
  const goal = (await target.boundingBox())!;
  const start = await tip();
  await drag(goal.x + goal.width / 2 - start.x, goal.y + goal.height / 2 - start.y, async () => {
    await expect(readout(page)).toContainText('Open seating');
    await expect(readout(page)).toContainText('Release to select');
    await expect(page.locator('.report-loupe')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirm location' })).toBeDisabled();
  });
  await expect(page).toHaveURL(/\/report\/b\/chi-wah\?floor=chi-wah-2f&area=chi-wah-2f-open-seating$/);
  await expect(page.getByText('Snapped to Open seating')).toBeVisible();
  await expect(readout(page)).toContainText('Selected');
  await expect(target).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: 'Report Open seating' })).toHaveAttribute('href', '/report/chi-wah-2f-open-seating');

  // Far into the top-left corner (outside the building): nothing is selected any more.
  await drag(-600, -600);
  await expect(page).toHaveURL(/\/report\/b\/chi-wah\?floor=chi-wah-2f$/);
  await expect(readout(page)).toContainText('Not a reportable area');
  await expect(page.getByRole('button', { name: 'Confirm location' })).toBeDisabled();

});

test('after 50 points in a day a report still counts but earns 0 points', async ({ page }) => {
  await signIn(page, `cap${unique()}@hku.hk`, 'Reporter');
  const areas = ['main-library-1f-cafe', 'main-library-4f-reading-room', 'cpd-3f-lounge', 'knowles-2f-computer-lab', 'kk-leung-1f-study-lounge'];
  for (const areaId of areas) {
    const res = await page.request.post('/api/reports', { data: { areaId, level: 2, noise: 'quiet' } });
    expect(res.ok()).toBeTruthy();
  }

  await page.goto('/report/chi-wah-3f-quiet-zone');
  await expect(page.getByText('You’ve earned today’s 50 points from reports. This report still counts, but earns 0 points.')).toBeVisible();
  await crowd(page, 2).click();
  await noise(page, 'Quiet').click();
  await submit(page, 0).click();

  await expect(page).toHaveURL(/\/done$/);
  await expect(page.getByText('+0 points')).toBeVisible();
  await expect(page.getByText('Daily limit of 50 points reached')).toBeVisible();
  await expect(page.locator('.report-points__balance')).toContainText('160 pts');
});

test('a guest sees the locked state instead of the report screens', async ({ page }) => {
  await signIn(page, `guest${unique()}@gmail.com`, 'Guest');
  for (const path of ['/report', '/report/b/chi-wah', `/report/${ROOM}`]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: LOCKED })).toBeVisible();
    await expect(page.getByRole('button', { name: /Submit report/ })).toHaveCount(0);
  }
  expect((await page.request.post('/api/reports', { data: { areaId: ROOM, level: 2, noise: 'quiet' } })).status()).toBe(403);
});
