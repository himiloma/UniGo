import { expect, test, type Browser, type Page } from '@playwright/test';
import { manualSignIn } from './helpers';

// Pair devices: a phone and a big screen type the same number, then mirror each other.
// Two browser contexts = two devices with separate cookies and localStorage.
// Set SHOTS=<dir> to also save screenshots of the Pair screens and the Paired pill.
const SHOTS = process.env.SHOTS;
const AREA = 'chi-wah-2f-northwest-corner';
const FOLLOW = { timeout: 8000 }; // the other device follows within a poll or two; allow for page loads
const unique = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const pairCode = () => String(Math.floor(100000 + Math.random() * 900000));

/** `manual`: these devices show Welcome and the email sign-in instead of entering automatically. */
async function devices(browser: Browser, manual: { phone?: boolean; screen?: boolean } = {}) {
  const phoneCtx = await browser.newContext({ viewport: { width: 402, height: 874 } });
  const screenCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  if (manual.phone) await manualSignIn(phoneCtx);
  if (manual.screen) await manualSignIn(screenCtx);
  const phone = await phoneCtx.newPage();
  const screen = await screenCtx.newPage();
  const errors: string[] = [];
  for (const [name, page] of [['phone', phone], ['screen', screen]] as const) {
    page.on('pageerror', (err) => errors.push(`${name}: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) errors.push(`${name}: ${msg.text()}`);
    });
  }
  return { phone, screen, errors, close: () => Promise.all([phoneCtx.close(), screenCtx.close()]) };
}

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize()!.width}.png` });
}

/** Sign in through the real screens (demo mode shows the code). */
async function signInOn(page: Page, email: string, name: string) {
  await page.getByLabel('HKU email').fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Use this code' }).click();
  await page.getByRole('button', { name: 'Verify email' }).click();
  await page.getByLabel('Display name').fill(name);
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await expect(page).toHaveURL(/\/home$/);
}

async function enterPairCode(page: Page, code: string) {
  await expect(page.getByRole('heading', { name: 'Pair devices' })).toBeVisible();
  await page.getByLabel('Pairing number').fill(code);
  await page.getByRole('button', { name: 'Pair', exact: true }).click();
}

const pill = (page: Page) => page.getByRole('button', { name: /^Paired/ });
const path = (page: Page) => new URL(page.url()).pathname + new URL(page.url()).search;
const balance = async (page: Page) => (await (await page.request.get('/api/live')).json()).balance as number;
const scrollRatio = (page: Page) =>
  page.evaluate(() => window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight));

/** Both devices show the same route. */
async function expectSameRoute(leader: Page, follower: Page, url: RegExp) {
  await expect(leader).toHaveURL(url);
  await expect(follower).toHaveURL(url, FOLLOW);
  expect(path(follower)).toBe(path(leader));
}

test('phone and big screen pair, share the session and mirror each other', async ({ browser }) => {
  test.setTimeout(120_000);
  // The phone signs in by email; the big screen is an ordinary visitor (entered automatically as "Student").
  const { phone, screen, errors, close } = await devices(browser, { phone: true });
  const code = pairCode();

  await phone.goto('/signin');
  await signInOn(phone, `pair${unique()}@connect.hku.hk`, 'Presenter');
  await screen.goto('/');
  await expect(screen).toHaveURL(/\/home$/);
  expect((await (await screen.request.get('/api/me')).json()).user.displayName).toBe('Student');

  // ── Pair devices is on the Profile page. Same number on both: the phone waits, the big screen joins. ──
  await screen.getByRole('link', { name: 'Open profile' }).click();
  await screen.getByRole('link', { name: 'Pair devices' }).click();
  await expect(screen).toHaveURL(/\/pair$/);
  await expect(screen.getByRole('heading', { name: 'Pair devices' })).toBeVisible();
  await shot(screen, 'pair-enter');

  await phone.getByRole('link', { name: 'Open profile' }).click();
  await phone.getByRole('link', { name: 'Pair devices' }).click();
  await expect(phone.getByRole('heading', { name: 'Pair devices' })).toBeVisible();
  await shot(phone, 'pair-enter');
  await enterPairCode(phone, code);
  await expect(phone.getByRole('heading', { name: 'Waiting for the other device…' })).toBeVisible();
  await expect(phone.getByLabel(`Pairing number ${code}`)).toBeVisible();
  await expect(phone.getByText(/Expires in [01]:\d\d/)).toBeVisible();
  await shot(phone, 'pair-waiting');
  await enterPairCode(screen, code);

  // The big screen is now signed in as the phone's user and both are on Home.
  await expectSameRoute(phone, screen, /\/home$/);
  await expect(screen.getByRole('link', { name: 'Open profile' })).toContainText('P');
  expect((await (await screen.request.get('/api/me')).json()).user.displayName).toBe('Presenter');
  await expect(pill(phone)).toBeVisible();
  await expect(pill(screen)).toBeVisible();
  expect(await balance(screen)).toBe(110);
  await shot(phone, 'paired-home');
  await shot(screen, 'paired-home');

  // ── Drive from the phone: Home -> Campus map -> a building -> Chi Wah indoors -> a zone. ──
  await phone.getByRole('link', { name: /Campus Explorer/ }).click();
  await expectSameRoute(phone, screen, /\/campus$/);
  await shot(phone, 'paired-campus');
  await phone.getByRole('button', { name: /^Main Library: / }).click();
  await expectSameRoute(phone, screen, /\/campus\?b=main-library$/);
  await expect(screen.getByRole('region', { name: 'Selected building' })).toContainText('Indoor map not available yet');
  await phone.getByTestId('campus-building-chi-wah').click();
  await expect(screen.getByRole('region', { name: 'Selected building' }).getByRole('heading', { name: 'Chi Wah' })).toBeVisible(FOLLOW);
  await phone.getByRole('link', { name: 'Open Chi Wah Learning Commons indoor map' }).click();
  await expectSameRoute(phone, screen, /\/campus\/b\/chi-wah$/);
  await phone.getByRole('group', { name: 'Floor' }).getByRole('link', { name: '3/F' }).click();
  await expectSameRoute(phone, screen, /\/campus\/b\/chi-wah\?floor=chi-wah-3f$/);
  await phone.getByRole('button', { name: /^Window seats: / }).click();
  await expect(screen.getByRole('region', { name: 'Selected zone' }).getByRole('heading', { name: 'Window seats · 3/F' })).toBeVisible(FOLLOW);
  await phone.getByRole('link', { name: 'See details of Window seats' }).click();
  await expectSameRoute(phone, screen, /\/campus\/area\/chi-wah-3f-window-seats$/);
  await expect(screen.getByRole('heading', { name: 'Window seats · 3/F' })).toBeVisible();

  // ── Filters sheet (a switch, part of the URL), results, route, "Start walking", arrival -> report form. ──
  await phone.getByRole('link', { name: 'Back to Chi Wah' }).click();
  await phone.getByRole('link', { name: 'Back to campus map' }).click();
  await expectSameRoute(phone, screen, /\/campus$/);
  await phone.getByRole('group', { name: 'Filters' }).getByRole('link', { name: 'Filters' }).click();
  const campusSheet = screen.getByRole('dialog', { name: 'Filters' });
  await expect(campusSheet).toBeVisible(FOLLOW);
  await phone.getByRole('dialog').getByRole('switch', { name: 'Quiet' }).check();
  await expect(campusSheet.getByRole('switch', { name: 'Quiet' })).toBeChecked(FOLLOW);
  await expect(screen).toHaveURL(/quiet=1/);
  await phone.getByRole('dialog').getByRole('link', { name: /^Show \d+ places$/ }).click();
  await expectSameRoute(phone, screen, /\/campus\?.*view=list/);
  await expect(screen.getByRole('heading', { level: 1 })).toHaveText(await phone.getByRole('heading', { level: 1 }).innerText());
  await phone.getByTestId(`campus-place-${AREA}`).click();
  await expectSameRoute(phone, screen, new RegExp(`/campus/area/${AREA}/route$`));
  await phone.getByRole('link', { name: 'Start walking' }).click();
  await expectSameRoute(phone, screen, new RegExp(`/campus/area/${AREA}/route\\?walking=1$`));
  await expect(screen.getByText('Walking to 2/F Northwest corner')).toBeVisible();
  await phone.getByRole('link', { name: /I’ve arrived/ }).click();
  await expectSameRoute(phone, screen, new RegExp(`/report/${AREA}$`));

  // Level, noise and the note appear on the big screen as they are chosen on the phone.
  await phone.getByRole('radiogroup', { name: 'CROWD LEVEL' }).locator('label').nth(3).click();
  await expect(screen.getByRole('radio', { name: '4 Busy' })).toBeChecked(FOLLOW);
  await phone.getByRole('radiogroup', { name: 'NOISE LEVEL' }).getByText('Loud', { exact: true }).click();
  await expect(screen.getByRole('radio', { name: 'Loud' })).toBeChecked(FOLLOW);
  await expect(screen.getByRole('radio', { checked: true })).toHaveCount(2);
  await phone.getByLabel('FACILITY ISSUE (OPTIONAL)').pressSequentially('Queue at the door', { delay: 15 });
  await expect(screen.getByLabel('FACILITY ISSUE (OPTIONAL)')).toHaveValue('Queue at the door', FOLLOW);
  await expect(screen.getByRole('button', { name: 'Submit report · +10 pts' })).toBeEnabled();

  // Submit once on the phone: both reach the result, and the server has exactly one report.
  await phone.getByRole('button', { name: 'Submit report · +10 pts' }).click();
  await expectSameRoute(phone, screen, new RegExp(`/report/${AREA}/done$`));
  for (const page of [phone, screen]) {
    await expect(page.getByRole('heading', { name: 'Report submitted' })).toBeVisible();
    await expect(page.getByText('+10 points')).toBeVisible();
    await expect(page.locator('.report-points__balance')).toContainText('120 pts');
    expect(await balance(page)).toBe(120);
  }
  const ledger = (await (await phone.request.get('/api/points/ledger')).json()).entries as Array<{ reason: string; delta: number }>;
  expect(ledger.filter((e) => e.reason === 'report')).toHaveLength(1);
  expect(ledger).toHaveLength(2); // welcome + one report

  // ── Report & Earn's own picker: the pin, a floor chip and a tapped area mirror (the trackpad itself is per device). ──
  await phone.getByRole('link', { name: 'Back to home' }).click();
  await expectSameRoute(phone, screen, /\/home$/);
  await phone.getByRole('link', { name: /Report & Earn/ }).click();
  await expectSameRoute(phone, screen, /\/report$/);
  await phone.getByTestId('report-pin-chi-wah').click();
  await expectSameRoute(phone, screen, /\/report\/b\/chi-wah$/);
  await phone.getByRole('group', { name: 'Floor' }).getByRole('button', { name: '2/F' }).click();
  await expectSameRoute(phone, screen, /\/report\/b\/chi-wah\?floor=chi-wah-2f$/);
  await phone.getByTestId('report-area-chi-wah-2f-open-seating').click();
  await expectSameRoute(phone, screen, /\/report\/b\/chi-wah\?floor=chi-wah-2f&area=chi-wah-2f-open-seating$/);
  await expect(screen.getByRole('link', { name: 'Report Open seating' })).toBeVisible();
  await expect(screen.getByTestId('report-area-chi-wah-2f-open-seating')).toHaveAttribute('aria-pressed', 'true');
  await phone.getByRole('button', { name: 'Back' }).click();
  await phone.getByRole('button', { name: 'Back' }).click();
  await expectSameRoute(phone, screen, /\/home$/);

  // ── Drive from the big screen: Rewards -> café voucher -> redeem. The phone follows. ──
  await screen.getByRole('link', { name: /Rewards/ }).click();
  await expectSameRoute(screen, phone, /\/rewards$/);
  await expect(phone.getByRole('region', { name: 'Points balance' })).toContainText('120 pts');
  await screen.getByRole('group', { name: 'Filter by category' }).getByRole('button', { name: 'Food & drink' }).click();
  await expect(phone.getByRole('button', { name: 'Food & drink' })).toHaveAttribute('aria-pressed', 'true', FOLLOW);
  await screen.getByRole('link', { name: /Café voucher/ }).click();
  await expectSameRoute(screen, phone, /\/rewards\/[\w-]+$/);
  await expect(phone.getByRole('button', { name: 'Confirm redemption · 100 pts' })).toBeVisible();
  await screen.getByRole('button', { name: 'Confirm redemption · 100 pts' }).click();
  await expect(screen.getByRole('heading', { name: 'Reward redeemed' })).toBeVisible();
  await expect(phone.getByRole('heading', { name: 'Reward redeemed' })).toBeVisible(FOLLOW);
  const voucher = (await screen.locator('.rewards-voucher__code').innerText()).trim();
  await expect(phone.locator('.rewards-voucher__code')).toHaveText(voucher);
  for (const page of [phone, screen]) expect(await balance(page)).toBe(20);
  const wallet = (await (await screen.request.get('/api/wallet')).json()).items as Array<{ code: string }>;
  expect(wallet.map((i) => i.code)).toEqual([voucher]); // one wallet item, not two

  // The phone leads again: pass, then back to Home with the app's back buttons.
  await phone.getByRole('main').getByRole('link', { name: 'Wallet' }).click();
  await expectSameRoute(phone, screen, /\/wallet\/.+/);
  await expect(screen.locator('.wallet-pass__code')).toHaveText(voucher);
  await phone.getByRole('button', { name: 'Back' }).click();
  await expectSameRoute(phone, screen, /\/wallet$/);
  await phone.getByRole('button', { name: 'Back' }).click();
  await expectSameRoute(phone, screen, /\/home$/);

  // ── Beyond Campus: a place, scrolling, search-as-you-type, the Filters page, browser Back. ──
  await phone.getByRole('link', { name: /Beyond Campus/ }).click();
  await expectSameRoute(phone, screen, /\/beyond$/);
  await expect(screen.locator('.beyond-item').first()).toBeVisible();
  await phone.getByRole('link', { name: '#24 Foodstation', exact: true }).click();
  await expectSameRoute(phone, screen, /\/beyond\/places\/foodstation$/);
  await expect(screen.getByRole('heading', { level: 1, name: '#24 Foodstation' })).toBeVisible();
  await phone.mouse.move(200, 500);
  await phone.mouse.wheel(0, 900);
  await expect.poll(() => scrollRatio(phone)).toBeGreaterThan(0.2);
  await expect.poll(async () => Math.abs((await scrollRatio(screen)) - (await scrollRatio(phone))), FOLLOW).toBeLessThan(0.03);
  // ... and the other way round, without the first device echoing it back.
  await screen.mouse.move(640, 400);
  await screen.mouse.wheel(0, -5000);
  await expect.poll(() => scrollRatio(phone), FOLLOW).toBe(0);
  await screen.waitForTimeout(600);
  expect(await scrollRatio(screen)).toBe(0);
  await phone.getByRole('button', { name: 'Back to places' }).click();
  await expectSameRoute(phone, screen, /\/beyond$/);

  await phone.getByRole('link', { name: 'Search places or categories' }).click();
  await expectSameRoute(phone, screen, /\/beyond\/search$/);
  await phone.getByRole('textbox', { name: 'Search places or categories' }).pressSequentially('coffee', { delay: 30 });
  await expect(screen.getByRole('textbox', { name: 'Search places or categories' })).toHaveValue('coffee', FOLLOW);
  await expectSameRoute(phone, screen, /\/beyond\/search\?q=coffee$/);
  await expect(screen.locator('.beyond-explore__count')).toHaveText(await phone.locator('.beyond-explore__count').innerText());
  await phone.getByRole('button', { name: 'Back' }).click();
  await expectSameRoute(phone, screen, /\/beyond$/);

  await phone.getByRole('link', { name: 'Filters', exact: true }).click();
  await expectSameRoute(phone, screen, /\/beyond\/filters$/);
  await phone.getByRole('checkbox', { name: 'Wi-Fi available' }).check();
  await expect(screen.getByRole('checkbox', { name: 'Wi-Fi available' })).toBeChecked(FOLLOW);
  await phone.getByRole('group', { name: 'Place type' }).getByText('Café', { exact: true }).click();
  await expect(screen.getByRole('radio', { name: 'Café' })).toBeChecked(FOLLOW);
  await expectSameRoute(phone, screen, /\/beyond\/filters\?type=cafe&wifi=1$/);
  await phone.getByRole('link', { name: /^Show results/ }).click();
  await expectSameRoute(phone, screen, /\/beyond\?type=cafe&wifi=1$/);
  await expect(screen.getByRole('link', { name: 'Filters, 2 applied' })).toBeVisible();

  await phone.goBack();
  await expectSameRoute(phone, screen, /\/beyond$/);

  // ── Unpair from the big screen: both pills go, and the devices stop following each other. ──
  await pill(screen).click();
  await expect(screen.getByRole('dialog', { name: 'Paired devices' })).toContainText('also happens on the other device');
  if (SHOTS) {
    await pill(phone).click();
    await phone.waitForTimeout(300); // let the menus finish fading in
    await shot(phone, 'paired-menu');
    await shot(screen, 'paired-menu');
    await pill(phone).click();
  }
  await screen.getByRole('button', { name: 'Unpair' }).click();
  await expect(pill(screen)).toHaveCount(0);
  await expect(pill(phone)).toHaveCount(0, FOLLOW);
  await phone.getByRole('button', { name: 'Back' }).click();
  await expect(phone).toHaveURL(/\/home$/);
  await screen.waitForTimeout(1200);
  await expect(screen).toHaveURL(/\/beyond$/);

  expect(errors).toEqual([]);
  await close();
});

test('pairing while signed out: a sign-in or sign-out on one device happens on both', async ({ browser }) => {
  test.setTimeout(90_000);
  // Both devices have signed out before, so they show Welcome instead of entering automatically.
  const { phone, screen, errors, close } = await devices(browser, { phone: true, screen: true });
  const code = pairCode();

  // The big screen opens the room first this time; a third device cannot use the number.
  await screen.goto('/pair');
  await enterPairCode(screen, code);
  await expect(screen.getByRole('heading', { name: 'Waiting for the other device…' })).toBeVisible();
  await shot(screen, 'pair-waiting');
  await phone.goto('/pair');
  await enterPairCode(phone, code);
  await expectSameRoute(phone, screen, /\/$/);
  await expect(pill(phone)).toBeVisible();
  await expect(pill(screen)).toBeVisible();
  if (SHOTS) await expect(phone.getByText('Devices paired')).toBeHidden({ timeout: 6000 }); // toast gone
  await shot(phone, 'paired-welcome');
  await shot(screen, 'paired-welcome');

  const third = await browser.newContext();
  const outsider = await third.newPage();
  await outsider.goto('/pair');
  await enterPairCode(outsider, code);
  await expect(outsider.getByRole('alert')).toContainText('already in use');
  // A fresh number waits, and Cancel returns to the form.
  await outsider.getByLabel('Pairing number').fill(pairCode());
  await outsider.getByRole('button', { name: 'Pair', exact: true }).click();
  await outsider.getByRole('button', { name: 'Cancel' }).click();
  await expect(outsider.getByRole('heading', { name: 'Pair devices' })).toBeVisible();
  await third.close();

  // Sign in on the phone: the big screen walks through the same screens and ends up signed in.
  const email = `duo${unique()}@connect.hku.hk`;
  await phone.getByRole('link', { name: 'Get started' }).click();
  await expectSameRoute(phone, screen, /\/signin$/);
  await phone.getByLabel('HKU email').pressSequentially(email, { delay: 5 });
  await expect(screen.getByLabel('HKU email')).toHaveValue(email, FOLLOW);
  await phone.getByRole('button', { name: 'Continue' }).click();
  await expectSameRoute(phone, screen, /\/verify$/);
  await expect(screen.locator('.auth-mail__code')).toHaveText(await phone.locator('.auth-mail__code').innerText());
  await phone.getByRole('button', { name: 'Use this code' }).click();
  await phone.getByRole('button', { name: 'Verify email' }).click();
  await expectSameRoute(phone, screen, /\/setup$/);
  await phone.getByLabel('Display name').pressSequentially('Duo', { delay: 10 });
  await phone.getByLabel('Birthday (Optional)').pressSequentially('0512', { delay: 10 });
  await expect(screen.getByLabel('Birthday (Optional)')).toHaveValue('05 / 12', FOLLOW);
  await phone.getByRole('button', { name: 'Start exploring' }).click();
  await expectSameRoute(phone, screen, /\/home$/);
  const users = await Promise.all([phone, screen].map(async (page) => (await (await page.request.get('/api/me')).json()).user));
  expect(users[0].email).toBe(email);
  expect(users[1]).toEqual(users[0]);
  expect(await balance(screen)).toBe(110); // one account, one welcome bonus

  // Pairing survives a reload of the follower, which then catches up with where the phone is.
  await phone.getByRole('link', { name: /Report & Earn/ }).click();
  await expectSameRoute(phone, screen, /\/report$/);
  await screen.goto('/home');
  await expect(pill(screen)).toBeVisible();
  await expectSameRoute(phone, screen, /\/report$/);

  // Sign out on the big screen: the phone is signed out too.
  await screen.getByRole('button', { name: 'Back' }).click();
  await screen.getByRole('link', { name: 'Open profile' }).click();
  await expectSameRoute(screen, phone, /\/profile$/);
  await expect(phone.getByText('5 December')).toBeVisible(); // the birthday typed on the phone
  await screen.getByRole('button', { name: /Sign out/ }).click();
  await expect(screen.getByRole('link', { name: 'Get started' })).toBeVisible();
  await expect(phone.getByRole('link', { name: 'Get started' })).toBeVisible(FOLLOW);
  expect((await (await phone.request.get('/api/me')).json()).user).toBeNull();
  await expect(pill(phone)).toBeVisible(); // still paired

  // The Pair screen shows the pairing while it lasts. Welcome has no link to it, so the phone
  // (the device used last) opens it by address and the big screen follows.
  await phone.getByRole('link', { name: 'Get started' }).click();
  await expectSameRoute(phone, screen, /\/signin$/);
  await phone.goto('/pair');
  await expectSameRoute(phone, screen, /\/pair$/);
  for (const page of [phone, screen]) await expect(page.getByRole('heading', { name: 'Devices paired' })).toBeVisible();
  await shot(phone, 'pair-paired');
  await phone.getByRole('button', { name: 'Unpair' }).click();
  await expect(phone.getByRole('heading', { name: 'Pair devices' })).toBeVisible();
  await expect(screen.getByRole('heading', { name: 'Pair devices' })).toBeVisible(FOLLOW);
  await expect(pill(screen)).toHaveCount(0);

  expect(errors).toEqual([]);
  await close();
});

test('the demo tools and the staff page mirror too: select, checkbox, one simulated batch, PIN', async ({ browser }) => {
  test.setTimeout(60_000);
  // Two ordinary visitors (each entered automatically on its own account); pairing puts both on the first one's.
  const { phone, screen, errors, close } = await devices(browser);
  const code = pairCode();
  await screen.goto('/pair');
  await enterPairCode(screen, code);
  await phone.goto('/pair');
  await enterPairCode(phone, code);
  await expect(pill(screen)).toBeVisible();
  await expect(pill(phone)).toBeVisible();
  await expectSameRoute(phone, screen, /\/home$/);
  const [first, second] = await Promise.all([screen, phone].map(async (page) => (await (await page.request.get('/api/me')).json()).user));
  expect(second.id).toBe(first.id);

  // The phone opens /demo by address; the big screen jumps there with the phone's first action.
  await phone.goto('/demo');
  await phone.locator('#demo-area').selectOption(AREA);
  await expect(screen).toHaveURL(/\/demo$/, FOLLOW);
  await expect(screen.locator('#demo-area')).toHaveValue(AREA, FOLLOW);
  await phone.getByRole('button', { name: '5 Full' }).click();
  await expect(screen.getByRole('button', { name: '5 Full' })).toHaveAttribute('aria-pressed', 'true', FOLLOW);

  const reportsBefore = (await (await phone.request.get('/api/demo/info')).json()).counts.reports as number;
  await phone.getByRole('button', { name: 'Add 5 reports' }).click();
  for (const page of [phone, screen]) await expect(page.getByText('5 reports added · levels now')).toBeVisible(FOLLOW);
  expect((await (await phone.request.get('/api/demo/info')).json()).counts.reports).toBe(reportsBefore + 5); // not 10

  await phone.getByRole('button', { name: 'Reset demo data' }).click();
  const confirm = screen.getByRole('dialog', { name: 'Reset demo data?' });
  const keep = confirm.getByRole('checkbox', { name: /Keep accounts signed in/ });
  await expect(confirm).toBeVisible(FOLLOW);
  const before = await keep.isChecked();
  await phone.getByText('Keep accounts signed in').click();
  await expect(keep).toBeChecked({ checked: !before, ...FOLLOW });
  await phone.getByRole('dialog').getByRole('checkbox').click(); // straight on the box this time
  await expect(keep).toBeChecked({ checked: before, ...FOLLOW });
  await phone.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirm).toBeHidden(FOLLOW);

  // Staff page, driven from the big screen: typing the PIN unlocks both.
  await screen.getByRole('link', { name: 'Open staff page' }).click();
  await expectSameRoute(screen, phone, /\/staff$/);
  await screen.getByLabel('Staff PIN').pressSequentially('2580', { delay: 30 });
  for (const page of [screen, phone]) await expect(page.getByLabel('Coupon or voucher code')).toBeVisible(FOLLOW);

  expect(errors).toEqual([]);
  await close();
});
