import { expect, test, type Page } from '@playwright/test';
import { LIVE, LOCKED, signIn, watchErrors } from './helpers';

// In Campus: map -> Chi Wah indoor plan -> area -> quieter places -> route; filters and results;
// live updates; guest lock. Only Chi Wah Learning Commons has an indoor map.
// Set SHOTS=<dir> to also save a screenshot of every screen.
const AREA = 'chi-wah-2f-northwest-corner';
const OTHER = 'chi-wah-2f-open-seating';
const stamp = Date.now().toString().slice(-7);
const CROWD = /(Empty|Light|Moderate|Busy|Full) \d+%/;

interface Area {
  id: string; name: string; indoor: boolean; type: string; quietZone: boolean; powerOutlets: boolean;
  outletsFree: number | null; crowd: { percent: number; reportCount: number };
}

async function shot(page: Page, name: string) {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
}
const indoorAreas = async (page: Page) =>
  ((await (await page.request.get('/api/campus/areas')).json()) as { areas: Area[] }).areas.filter((a) => a.indoor);

test('HKU member goes from the map to Chi Wah indoors, an area, quieter places and the route', async ({ page }) => {
  const errors: string[] = [];
  watchErrors(page, 'campus', errors);
  await signIn(page, `c${stamp}@connect.hku.hk`);
  await page.goto('/home');
  await page.getByRole('link', { name: /Campus Explorer/ }).click();
  await expect(page).toHaveURL(/\/campus$/);

  // Map: twelve building buttons with word + percent, the legend, the reports line.
  await expect(page.getByRole('heading', { name: 'Campus map' })).toBeVisible();
  await expect(page.locator('.campusx-map__building')).toHaveCount(12);
  await expect(page.getByTestId('campus-building-print-shop')).toContainText(CROWD);
  await expect(page.getByRole('list', { name: 'Crowd levels' }).first().getByRole('listitem')).toHaveCount(5);
  await expect(page.locator('.campusx-legend__reports')).toHaveText(/\d+ student reports? · updated|No student reports in the last 30 min/);
  // An MTR exit is not on the map, so there is no "You are here" dot.
  await expect(page.locator('.campusx-here')).toHaveCount(0);
  await shot(page, 'map');

  // The card starts on Chi Wah (the building with an indoor map); another building has none.
  const card = page.getByRole('region', { name: 'Selected building' });
  await expect(card.getByRole('heading', { name: 'Chi Wah' })).toBeVisible();
  await page.getByRole('button', { name: /^Main Library: / }).click();
  await expect(page).toHaveURL(/\/campus\?b=main-library$/);
  await expect(page.getByTestId('campus-building-main-library')).toHaveAttribute('aria-pressed', 'true');
  await expect(card.getByRole('heading', { name: 'Main Library' })).toBeVisible();
  await expect(card).toContainText('Indoor map not available yet');
  await expect(card.getByRole('link')).toHaveCount(0);

  await page.getByTestId('campus-building-chi-wah').click();
  await expect(card).toContainText(CROWD);
  await expect(card).toContainText(/\d+ outlets? free · \d+ min walk/);
  await card.getByRole('link', { name: 'Open Chi Wah Learning Commons indoor map' }).click();

  // Indoor: opens on 2/F; 4/F has no data.
  await expect(page).toHaveURL(/\/campus\/b\/chi-wah$/);
  await expect(page.getByRole('heading', { name: 'Chi Wah · Indoor' })).toBeVisible();
  const floors = page.getByRole('group', { name: 'Floor' });
  await expect(floors.getByRole('link', { name: '2/F' })).toHaveAttribute('aria-current', 'true');
  await expect(floors.getByRole('button', { name: '4/F (no indoor map yet)' })).toBeDisabled();
  await expect(page.locator('.campusx-plan__zone')).toHaveCount(4);
  const zoneCard = page.getByRole('region', { name: 'Selected zone' });
  await expect(zoneCard.getByRole('heading', { name: 'Northwest corner · 2/F' })).toBeVisible();
  await shot(page, 'indoor');

  // Another floor, and back.
  await floors.getByRole('link', { name: '1/F' }).click();
  await expect(page).toHaveURL(/\/campus\/b\/chi-wah\?floor=chi-wah-1f$/);
  await expect(page.locator('.campusx-plan__zone')).toHaveCount(7);
  await floors.getByRole('link', { name: '2/F' }).click();

  // First tap selects a zone, a second tap (or the card) opens it.
  await page.getByRole('button', { name: /^Open seating: / }).click();
  await expect(page).toHaveURL(new RegExp(`/campus/b/chi-wah\\?floor=chi-wah-2f&area=${OTHER}$`));
  await expect(zoneCard.getByRole('heading', { name: 'Open seating · 2/F' })).toBeVisible();
  await expect(zoneCard.getByRole('link', { name: 'See details of Open seating' })).toHaveAttribute('href', `/campus/area/${OTHER}`);
  await page.getByTestId(`campus-area-${AREA}`).click();
  await expect(zoneCard.getByRole('heading', { name: 'Northwest corner · 2/F' })).toBeVisible();
  await page.getByRole('link', { name: /^Northwest corner: .*selected — see details$/ }).click();

  // Area: level, facts, the typical day, quieter places.
  await expect(page).toHaveURL(new RegExp(`/campus/area/${AREA}$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Chi Wah' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Northwest corner · 2/F' })).toBeVisible();
  await expect(page.getByText(/^Chi Wah · \d+ min walk from HKU MTR Exit B1$/)).toBeVisible();
  const facts = page.locator('.campusx-facts');
  await expect(facts).toContainText(/Crowd level[1-5] \/ 5/);
  await expect(facts.getByRole('img', { name: CROWD })).toBeVisible();
  await expect(facts).toContainText(/Power outlets\d+ free of \d+/);
  await expect(facts).toContainText(/Last updated(No recent reports|.+ · \d+ reports?)/);
  await expect(page.getByRole('img', { name: /Typical crowd level from 9am to 9pm/ })).toBeVisible();
  const quieter = page.getByRole('link', { name: /^See \d+ quieter places?$/ });
  await expect(quieter).toHaveAttribute('href', `/campus?view=list&quieter=${AREA}&sort=quiet`);
  await shot(page, 'area');

  // The two neighbours in the sketch open their own page.
  await page.getByRole('link', { name: /^Discussion rooms/ }).click();
  await expect(page).toHaveURL(/\/campus\/area\/chi-wah-2f-discussion-rooms$/);
  await page.goto(`/campus/area/${AREA}`);

  // Quieter places: only less crowded ones, quietest first; a card opens the route.
  const all = await indoorAreas(page);
  const here = all.find((a) => a.id === AREA)!;
  const expected = all.filter((a) => a.id !== AREA && a.crowd.percent < here.crowd.percent);
  await quieter.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${expected.length} place${expected.length === 1 ? '' : 's'} match${expected.length === 1 ? 'es' : ''}`);
  await expect(page.getByText('Quieter than Northwest corner · under 10 min walk')).toBeVisible();
  await expect(page.getByTestId(`campus-place-${OTHER}`)).toContainText('2/F Open seating');
  await shot(page, 'quieter');
  await page.getByTestId(`campus-place-${OTHER}`).click();
  await expect(page).toHaveURL(new RegExp(`/campus/area/${OTHER}/route$`));
  await page.goto(`/campus/area/${AREA}/route`);

  // Route: walk, arrival time, numbered steps.
  await expect(page.getByRole('heading', { level: 1, name: 'To 2/F Northwest corner' })).toBeVisible();
  const walk = page.locator('.campusx-card--route .campusx-card__title');
  await expect(walk).toHaveText(/^\d+ min · (\d+ m|\d\.\d km)$/);
  await expect(page.getByText(/^ARRIVES \d{1,2}:\d\d$/)).toBeVisible();
  const steps = page.getByRole('list', { name: 'Walking steps' }).getByRole('listitem');
  await expect(steps).toHaveCount(4);
  await expect(steps.last()).toContainText('Go to 2/F · Northwest corner');
  await expect(page.getByRole('img', { name: /Sketch of the way/ })).toBeVisible();
  const walkFromMtr = await walk.innerText();
  await shot(page, 'route');

  // "Start walking" turns into the arrival prompt, which opens the report form for this area.
  await page.getByRole('link', { name: 'Start walking' }).click();
  await expect(page).toHaveURL(new RegExp(`/campus/area/${AREA}/route\\?walking=1$`));
  await expect(page.getByText('Walking to 2/F Northwest corner')).toBeVisible();
  const arrived = page.getByRole('link', { name: 'I’ve arrived — report how busy it is' });
  await expect(arrived).toHaveAttribute('href', `/report/${AREA}`);
  await shot(page, 'route-walking');

  // The estimate follows the saved starting point.
  await page.request.put('/api/me/starting-point', { data: { startingPointId: 'chi-wah' } });
  await page.reload();
  await expect(walk).toHaveText(/^\d+ min/);
  await expect(walk).not.toHaveText(walkFromMtr);

  await arrived.click();
  await expect(page).toHaveURL(new RegExp(`/report/${AREA}$`));
  await expect(page.getByRole('heading', { name: 'Northwest corner' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('map chips, the Filters sheet and the results list', async ({ page }) => {
  await signIn(page, `l${stamp}@connect.hku.hk`);
  const all = await indoorAreas(page);
  const study = all.filter((a) => a.type === 'study');
  const quiet = study.filter((a) => a.quietZone);
  await page.goto('/campus');

  // Search dims the buildings that do not match.
  await page.getByRole('searchbox', { name: 'Search building or place' }).fill('library');
  await expect(page).toHaveURL(/\/campus\?q=library$/);
  await expect(page.locator('.campusx-map__building.is-dimmed')).toHaveCount(11);
  await expect(page.getByTestId('campus-building-main-library')).not.toHaveClass(/is-dimmed/);
  await page.getByRole('searchbox', { name: 'Search building or place' }).fill('');
  await expect(page.locator('.campusx-map__building.is-dimmed')).toHaveCount(0);

  // Chips: Study space is on by default; Quiet toggles.
  const chips = page.getByRole('group', { name: 'Filters' });
  await expect(chips.getByRole('button', { name: 'Study space' })).toHaveAttribute('aria-pressed', 'true');
  await chips.getByRole('button', { name: 'Quiet' }).click();
  await expect(page).toHaveURL(/\/campus\?quiet=1$/);
  await chips.getByRole('button', { name: 'Quiet' }).click();
  await expect(page).toHaveURL(/\/campus$/);

  // The sheet is part of the URL; Escape closes it.
  await chips.getByRole('link', { name: 'Filters' }).click();
  await expect(page).toHaveURL(/\/campus\?sheet=filters$/);
  const sheet = page.getByRole('dialog', { name: 'Filters' });
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await page.goto('/campus?sheet=filters');

  // The button counts the matching places as the filters change.
  const show = sheet.getByRole('link', { name: /^Show \d+ places?$/ });
  await expect(show).toHaveText(`Show ${study.length} places`);
  await sheet.getByRole('switch', { name: 'Quiet' }).check();
  await expect(page).toHaveURL(/quiet=1/);
  await expect(show).toHaveText(`Show ${quiet.length} places`);
  await sheet.getByRole('button', { name: 'Canteen' }).click();
  await expect(show).toHaveText('Show 0 places'); // Chi Wah has no canteen
  await sheet.getByRole('link', { name: 'Reset' }).click();
  await expect(sheet.getByRole('switch', { name: 'Quiet' })).not.toBeChecked();
  await expect(show).toHaveText(`Show ${all.length} places`);

  // Chi Wah is a 6-minute walk from the default starting point: a 5-minute limit leaves nothing.
  await sheet.getByLabel('Max walking time').fill('5');
  await expect(sheet.locator('output')).toHaveText('5 min');
  await expect(show).toHaveText('Show 0 places');
  await show.click();
  await expect(page.getByRole('heading', { level: 1, name: '0 places match' })).toBeVisible();
  await expect(page.getByText('No places match these filters.')).toBeVisible();
  await shot(page, 'results-empty');

  // Study space + Quiet -> the list.
  await page.goto('/campus?sheet=filters');
  await sheet.getByRole('switch', { name: 'Quiet' }).check();
  await sheet.getByRole('switch', { name: 'Power outlet' }).check();
  await expect(page).toHaveURL(/power=1/);
  await shot(page, 'filters');
  await show.click();
  await expect(page).toHaveURL(/view=list/);
  await expect(page).not.toHaveURL(/sheet=/);
  await expect(page.getByRole('heading', { level: 1, name: `${quiet.length} places match` })).toBeVisible();
  await expect(page.getByText('Quiet · Power outlet · under 10 min walk')).toBeVisible();
  const rows = page.locator('[data-testid^="campus-place-"]');
  await expect(rows).toHaveCount(quiet.length);
  await expect(rows.first()).toContainText(CROWD);
  await expect(rows.first()).toContainText(/\d+ min walk · outlets ✓/);
  await expect(rows.first()).toHaveAttribute('href', /^\/campus\/area\/chi-wah-.+\/route$/);
  await expect(page.getByText(`Showing ${quiet.length} of ${quiet.length}`)).toBeVisible();
  await shot(page, 'results');

  // Sorting.
  const sorts = page.getByRole('group', { name: 'Sort' });
  await expect(sorts.getByRole('link', { name: 'Sort: walk' })).toHaveAttribute('aria-current', 'true');
  await sorts.getByRole('link', { name: 'Quietest' }).click();
  await expect(page).toHaveURL(/sort=quiet/);
  const percents = (await rows.locator('.campusx-place__crowd').allInnerTexts()).map((t) => Number(/(\d+)%/.exec(t)?.[1]));
  expect(percents).toEqual([...percents].sort((a, b) => a - b));
  await sorts.getByRole('link', { name: 'Outlets' }).click();
  await expect(page).toHaveURL(/sort=outlets/);
  const mostOutlets = [...quiet].sort((a, b) => (b.outletsFree ?? -1) - (a.outletsFree ?? -1) || a.crowd.percent - b.crowd.percent)[0]!;
  await expect(rows.first()).toHaveAttribute('data-testid', `campus-place-${mostOutlets.id}`);

  // Back to the map keeps the filters.
  await page.getByRole('link', { name: 'Back to campus map' }).click();
  await expect(page).toHaveURL(/\/campus\?quiet=1&power=1$/);
  await expect(chips.getByRole('button', { name: 'Quiet' })).toHaveAttribute('aria-pressed', 'true');

  // Tab bar and the menu button.
  const tabs = page.getByRole('navigation', { name: 'Main' });
  await expect(tabs.getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page');
  await expect(tabs.getByRole('link', { name: 'Report' })).toHaveAttribute('href', '/report');
  await expect(tabs.getByRole('link', { name: 'Rewards' })).toHaveAttribute('href', '/rewards');
  await tabs.getByRole('link', { name: 'Me' }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await page.goto('/campus');
  await page.getByRole('link', { name: 'Menu' }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test('an area updates live when other students report', async ({ page }) => {
  await signIn(page, `v${stamp}@connect.hku.hk`);
  await page.goto(`/campus/area/${AREA}`);
  await expect(page.getByRole('heading', { name: 'Northwest corner · 2/F' })).toBeVisible();

  const before = ((await (await page.request.get(`/api/campus/areas/${AREA}`)).json()) as { area: Area }).area.crowd.reportCount;
  const res = await page.request.post('/api/demo/simulate', { data: { areaId: AREA, level: 5, count: 3 } });
  expect(res.ok()).toBeTruthy();

  // No reload: the live poll picks the new reports up. (Level 5 keeps this the busiest area for the other tests.)
  await expect(page.locator('.campusx-facts')).toContainText(`Last updatedjust now · ${before + 3} reports`, LIVE);
  const after = ((await (await page.request.get(`/api/campus/areas/${AREA}`)).json()) as { area: Area }).area.crowd.percent;
  await expect(page.locator('.campusx-facts').getByRole('img')).toHaveAccessibleName(new RegExp(` ${after}%$`));
  await shot(page, 'area-live');

  // The indoor plan and the map's report line show it too.
  await page.goto('/campus/b/chi-wah');
  await expect(page.getByTestId(`campus-area-${AREA}`)).toHaveAccessibleName(new RegExp(`^Northwest corner: \\w+ ${after}%`));
  await page.goto('/campus');
  await expect(page.locator('.campusx-legend__reports')).toHaveText(/\d+ student reports · updated just now/);
});

test('a guest can browse but sees reporting locked', async ({ page }) => {
  await signIn(page, `g${stamp}@gmail.com`);
  await page.goto(`/campus/area/${AREA}`);
  await expect(page.getByRole('heading', { name: 'Northwest corner · 2/F' })).toBeVisible();

  await page.goto(`/campus/area/${AREA}/route`);
  await page.getByRole('link', { name: 'Start walking' }).click();
  await expect(page.getByRole('button', { name: /I’ve arrived/ })).toBeDisabled();
  await page.getByRole('link', { name: LOCKED }).click();
  await expect(page).toHaveURL(new RegExp(`/report/${AREA}$`));
  await expect(page.getByRole('heading', { name: LOCKED })).toBeVisible();
  await shot(page, 'route-guest');
});

test('only Chi Wah opens indoors; a campus starting point puts the dot on the map', async ({ page }) => {
  await signIn(page, `m${stamp}@connect.hku.hk`);
  for (const path of ['/campus/b/main-library', '/campus/b/nope', '/campus/area/main-library-1f-cafe', '/campus/area/main-library-1f-cafe/route', '/campus/area/nope']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/campus$/);
    await expect(page.locator('.campusx-map__building')).toHaveCount(12);
  }
  // "Indoor" on the map opens the one indoor plan.
  await page.getByRole('group', { name: 'Map type' }).getByRole('link', { name: 'Indoor' }).click();
  await expect(page).toHaveURL(/\/campus\/b\/chi-wah$/);
  await page.getByRole('link', { name: 'Back to campus map' }).click();

  await expect(page.locator('.campusx-here')).toHaveCount(0);
  await page.request.put('/api/me/starting-point', { data: { startingPointId: 'main-library' } });
  await page.reload();
  await expect(page.locator('.campusx-here')).toContainText('You are here');
  await expect(page.getByTestId('campus-building-main-library')).toHaveAccessibleName(/, your starting point$/);
  await shot(page, 'map-here');
});
