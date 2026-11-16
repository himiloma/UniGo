import { expect, test, type Browser, type Page } from '@playwright/test';

// Pair devices: a phone and a big screen type the same number, then mirror each other.
// Two browser contexts = two devices with separate cookies and localStorage.
// Set SHOTS=<dir> to also save screenshots of the Pair screens and the Paired pill.
const SHOTS = process.env.SHOTS;
const AREA = 'chi-wah-2f-northwest-corner';
const FOLLOW = { timeout: 8000 }; // the other device follows within a poll or two; allow for page loads
const unique = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const pairCode = () => String(Math.floor(100000 + Math.random() * 900000));

async function devices(browser: Browser) {
  const phoneCtx = await browser.newContext({ viewport: { width: 402, height: 874 } });
  const screenCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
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
  const { phone, screen, errors, close } = await devices(browser);
  const code = pairCode();

  // ── Phone: sign in and set up. Big screen: signed out on Welcome. ──
  await phone.goto('/signin');
  await signInOn(phone, `pair${unique()}@connect.hku.hk`, 'Presenter');
  await screen.goto('/');
  await screen.getByRole('link', { name: 'Pair with another device' }).click();
  await expect(screen).toHaveURL(/\/pair$/);
  await expect(screen.getByRole('heading', { name: 'Pair devices' })).toBeVisible();
  await shot(screen, 'pair-enter');

  // ── Same number on both: the phone waits, the big screen joins. ──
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
  await expect(screen.getByRole('link', { name: /Rewards/ })).toContainText('110 pts');
  await shot(phone, 'paired-home');
  await shot(screen, 'paired-home');

  // ── Drive from the phone: Home -> Campus -> building -> floor -> area -> report. ──
  await phone.getByRole('link', { name: /Campus Explorer/ }).click();
  await expectSameRoute(phone, screen, /\/campus$/);
  await shot(phone, 'paired-campus');
  await phone.getByRole('link', { name: /^Chi Wah Learning Commons: \d/ }).click();
  await expectSameRoute(phone, screen, /\/campus\/b\/chi-wah$/);
  await phone.getByRole('tab', { name: '2/F' }).click();
  await expect(screen.getByRole('tab', { name: '2/F' })).toHaveAttribute('aria-selected', 'true', FOLLOW);
  await expect(screen.getByRole('heading', { name: 'Areas on 2/F' })).toBeVisible();
  await phone.getByRole('link', { name: /^Northwest corner: \d/ }).click();
  await expectSameRoute(phone, screen, new RegExp(`/campus/area/${AREA}$`));
  await expect(screen.getByRole('heading', { name: 'Northwest corner' })).toBeVisible();
  await phone.getByRole('link', { name: 'Report this area' }).click();
  await expectSameRoute(phone, screen, new RegExp(`/report/${AREA}$`));

  // Level, noise and the note appear on the big screen as they are chosen on the phone.
  await phone.getByRole('group', { name: 'How crowded is it?' }).getByText('Busy', { exact: true }).click();
  await expect(screen.getByRole('radio', { name: '4 Busy' })).toBeChecked(FOLLOW);
  await phone.getByRole('group', { name: 'How noisy is it?' }).getByText('Loud', { exact: true }).click();
  await expect(screen.getByRole('radio', { name: 'Loud' })).toBeChecked(FOLLOW);
  await expect(screen.getByRole('radio', { checked: true })).toHaveCount(2);
  await phone.getByLabel(/Note/).pressSequentially('Queue at the door', { delay: 15 });
  await expect(screen.getByLabel(/Note/)).toHaveValue('Queue at the door', FOLLOW);
  await expect(screen.getByRole('button', { name: 'Submit report · +10 pts' })).toBeEnabled();

  // Submit once on the phone: both reach the result, and the server has exactly one report.
  await phone.getByRole('button', { name: 'Submit report · +10 pts' }).click();
  await expectSameRoute(phone, screen, new RegExp(`/report/${AREA}/done$`));
  for (const page of [phone, screen]) {
    await expect(page.getByRole('heading', { name: 'Report submitted' })).toBeVisible();
    await expect(page.getByText('+10 points')).toBeVisible();
    await expect(page.getByText('120 pts')).toBeVisible();
    await expect(page.getByText('10 of 50 points from reports today')).toBeVisible();
    expect(await balance(page)).toBe(120);
  }
  const ledger = (await (await phone.request.get('/api/points/ledger')).json()).entries as Array<{ reason: string; delta: number }>;
  expect(ledger.filter((e) => e.reason === 'report')).toHaveLength(1);
  expect(ledger).toHaveLength(2); // welcome + one report

  // ── Drive from the big screen: Rewards -> café voucher -> redeem. The phone follows. ──
  await screen.getByRole('link', { name: 'Redeem rewards' }).click();
  await expectSameRoute(screen, phone, /\/rewards$/);
  await expect(phone.getByRole('region', { name: 'Points balance' })).toContainText('120 pts');
  await screen.getByRole('link', { name: /Café voucher/ }).click();
  await expectSameRoute(screen, phone, /\/rewards\/[\w-]+$/);
  await expect(phone.getByRole('button', { name: 'Redeem for 100 pts' })).toBeVisible();
  await screen.getByRole('button', { name: 'Redeem for 100 pts' }).click();
  await expect(screen.getByRole('heading', { name: 'Reward redeemed' })).toBeVisible();
  await expect(phone.getByRole('heading', { name: 'Reward redeemed' })).toBeVisible(FOLLOW);
  const voucher = (await screen.locator('.rewards-voucher__code').innerText()).trim();
  await expect(phone.locator('.rewards-voucher__code')).toHaveText(voucher);
  for (const page of [phone, screen]) expect(await balance(page)).toBe(20);
  const wallet = (await (await screen.request.get('/api/wallet')).json()).items as Array<{ code: string }>;
  expect(wallet.map((i) => i.code)).toEqual([voucher]); // one wallet item, not two

  // The phone leads again: pass, then back to Home with the app's back buttons.
  await phone.getByRole('link', { name: 'View in Wallet' }).click();
  await expectSameRoute(phone, screen, /\/wallet\/.+/);
  await expect(screen.locator('.wallet-pass__code')).toHaveText(voucher);
  await phone.getByRole('button', { name: /Back/ }).click();
  await expectSameRoute(phone, screen, /\/wallet$/);
  await phone.getByRole('button', { name: 'Back' }).click();
  await expectSameRoute(phone, screen, /\/home$/);
  await expect(screen.getByRole('link', { name: /Rewards/ })).toContainText('20 pts');

  // ── Beyond Campus: scrolling, typing, a sheet, browser Back. ──
  await phone.getByRole('link', { name: /Beyond Campus/ }).click();
  await expectSameRoute(phone, screen, /\/beyond$/);
  await expect(screen.locator('.beyond-list li').first()).toBeVisible();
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

  await phone.getByLabel('Search places or categories').pressSequentially('coffee', { delay: 30 });
  await expect(screen.getByLabel('Search places or categories')).toHaveValue('coffee', FOLLOW);
  await expectSameRoute(phone, screen, /\/beyond\?q=coffee$/);
  await expect(screen.locator('.beyond-results__meta strong')).toHaveText(await phone.locator('.beyond-results__meta strong').innerText());

  await phone.getByRole('button', { name: 'Filters' }).click();
  const sheet = screen.getByRole('dialog', { name: 'Filters' });
  await expect(sheet).toBeVisible(FOLLOW);
  await phone.getByRole('dialog').getByRole('button', { name: 'Wi-Fi' }).click();
  await expect(sheet.getByRole('button', { name: 'Wi-Fi' })).toHaveAttribute('aria-pressed', 'true', FOLLOW);
  await phone.keyboard.press('Escape');
  await expect(sheet).toBeHidden(FOLLOW);

  await phone.goBack();
  await expectSameRoute(phone, screen, /\/home$/);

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
  await phone.getByRole('link', { name: /Campus Explorer/ }).click();
  await expect(phone).toHaveURL(/\/campus$/);
  await screen.waitForTimeout(1200);
  await expect(screen).toHaveURL(/\/home$/);

  expect(errors).toEqual([]);
  await close();
});

test('pairing while signed out: a sign-in or sign-out on one device happens on both', async ({ browser }) => {
  test.setTimeout(90_000);
  const { phone, screen, errors, close } = await devices(browser);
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
  await phone.getByRole('button', { name: 'Start exploring' }).click();
  await expectSameRoute(phone, screen, /\/home$/);
  const users = await Promise.all([phone, screen].map(async (page) => (await (await page.request.get('/api/me')).json()).user));
  expect(users[0].email).toBe(email);
  expect(users[1]).toEqual(users[0]);
  await expect(screen.getByRole('link', { name: /Rewards/ })).toContainText('110 pts'); // one account, one welcome bonus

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
  await screen.getByRole('button', { name: /Sign out/ }).click();
  await expect(screen.getByRole('link', { name: 'Get started' })).toBeVisible();
  await expect(phone.getByRole('link', { name: 'Get started' })).toBeVisible(FOLLOW);
  expect((await (await phone.request.get('/api/me')).json()).user).toBeNull();
  await expect(pill(phone)).toBeVisible(); // still paired

  // The Pair screen shows the pairing while it lasts.
  await phone.getByRole('link', { name: 'Pair with another device' }).click();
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
  const { phone, screen, errors, close } = await devices(browser);
  const code = pairCode();
  await screen.goto('/pair');
  await enterPairCode(screen, code);
  await phone.goto('/pair');
  await enterPairCode(phone, code);
  await expect(pill(screen)).toBeVisible();
  await expect(pill(phone)).toBeVisible();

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
