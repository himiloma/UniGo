// API test for the campus, reports, rewards, wallet, beyond, staff and demo modules (docs/API.md).
//
//   node tests/api/run.mjs [baseUrl] [--allow-remote]
//
// baseUrl defaults to http://localhost:8787 (npm run dev:api).
// WARNING: the run calls POST /api/demo/reset several times, so it WIPES ALL DATA on the server it
// is pointed at. It refuses any host other than localhost unless --allow-remote is given.
//
// Rules that depend on time passing (cooldown, weekly limit, expiry, ended offers) are tested with
// the dev server's test clock; see the "time travel" section.

const args = process.argv.slice(2);
const allowRemote = args.includes('--allow-remote');
const base = (args.find((a) => !a.startsWith('--')) ?? 'http://localhost:8787').replace(/\/$/, '');

if (!allowRemote && !['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname)) {
  console.error(`Refusing to run against ${base}: this test resets all data. Pass --allow-remote to override.`);
  process.exit(2);
}

// ── tiny harness ──
let passed = 0;
const failures = [];
function check(name, ok, info) {
  if (ok) passed++;
  else {
    failures.push(name);
    console.error(`  FAIL ${name}${info === undefined ? '' : ` — ${JSON.stringify(info)}`}`);
  }
}
function section(title) {
  console.log(`• ${title}`);
}

/** One client = one cookie jar = one signed-in person. */
function client() {
  let cookie = '';
  async function call(method, path, body) {
    const res = await fetch(`${base}/api${path}`, {
      method,
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(self.clock ? { 'X-UniGo-Test-Now': String(self.clock) } : {}),
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    for (const line of res.headers.getSetCookie()) {
      const pair = line.split(';')[0];
      if (pair.startsWith('unigo_session=')) cookie = pair.endsWith('=') ? '' : pair;
    }
    return { status: res.status, body: await res.json().catch(() => null) };
  }
  const self = {
    /** Set to a time in ms to move this client's clock (local dev server only). */
    clock: null,
    get: (path) => call('GET', path),
    post: (path, body) => call('POST', path, body),
    put: (path, body) => call('PUT', path, body),
    patch: (path, body) => call('PATCH', path, body),
    async signIn(email, displayName) {
      const code = (await call('POST', '/auth/request-code', { email })).body.demoCode;
      const res = await call('POST', '/auth/verify', { email, code });
      if (res.status !== 200) throw new Error(`sign-in failed for ${email}: ${JSON.stringify(res.body)}`);
      if (displayName) await call('PATCH', '/me', { displayName });
      return res.body.user;
    },
  };
  return self;
}

/** Assert an error response: status + code (+ optional check on details). */
function expectError(name, res, status, code, detailsOk) {
  const err = res.body?.error;
  const ok = res.status === status && err?.code === code && typeof err?.message === 'string' && err.message.length > 0
    && (!detailsOk || (err.details && detailsOk(err.details)));
  check(`${name} -> ${status} ${code}`, ok, { status: res.status, body: res.body });
}
const isIso = (s) => typeof s === 'string' && !Number.isNaN(Date.parse(s)) && s.endsWith('Z');
const isLevel = (n) => Number.isInteger(n) && n >= 1 && n <= 5;
const CODE_RE = /^UNIGO-[A-Z2-9]{4}-[A-Z2-9]{4}$/;
const PIN = '2580';

const anon = client();
const alice = client(); // HKU member
const bob = client(); // second HKU member
const gina = client(); // guest
const balanceOf = async (who) => (await who.get('/live')).body.balance;

// ───────────────────────── demo: reset + info ─────────────────────────
section('demo reset / info');
{
  const reset = await anon.post('/demo/reset', {});
  check('reset ok', reset.status === 200 && reset.body.ok === true && isIso(reset.body.seededAt), reset);
  const info = (await anon.get('/demo/info')).body;
  check('info after reset', info.staffPin === PIN && info.counts.users === 0 && info.counts.walletItems === 0 && info.counts.reports > 0
    && info.seededAt === reset.body.seededAt && Number.isInteger(info.version), info);
  expectError('reset with bad keepAccounts', await anon.post('/demo/reset', { keepAccounts: 'yes' }), 400, 'BAD_REQUEST');
  expectError('reset with non-object body', await anon.post('/demo/reset', '[1]'), 400, 'BAD_REQUEST');
}

// ───────────────────────── signed-out access ─────────────────────────
section('signed out -> 401');
for (const [method, path] of [
  ['get', '/campus/map'], ['get', '/campus/areas'], ['get', '/campus/buildings/chi-wah'], ['get', '/campus/areas/chi-wah-1f-study-room-3'],
  ['get', '/campus/areas/chi-wah-1f-study-room-3/route'], ['post', '/reports'], ['get', '/reports/latest?areaId=chi-wah-1f-study-room-3'],
  ['get', '/rewards'], ['get', '/rewards/cafe-voucher-20'], ['post', '/rewards/cafe-voucher-20/redeem'],
  ['get', '/wallet'], ['get', '/wallet/x'], ['get', '/beyond/places'], ['get', '/beyond/places/foodstation'],
  ['get', '/offers'], ['get', '/offers/foodstation-lunch'], ['post', '/offers/foodstation-lunch/claim'],
]) {
  expectError(`${method.toUpperCase()} ${path}`, await anon[method](path), 401, 'UNAUTHENTICATED');
}

const aliceUser = await alice.signIn('apitest.alice@connect.hku.hk', 'Alice');
await bob.signIn('apitest.bob@hku.hk'); // no display name -> staff sees "Student"
const ginaUser = await gina.signIn('apitest.gina@gmail.com', 'Gina');
check('roles from email domain', aliceUser.role === 'hku' && ginaUser.role === 'guest');

section('demo codes');
{
  const codes = (await anon.get('/demo/codes')).body.codes;
  check('codes newest first, used', codes.length === 3 && codes[0].email === 'apitest.gina@gmail.com' && codes.every((c) => c.used
    && /^\d{6}$/.test(c.code) && isIso(c.createdAt) && isIso(c.expiresAt)), codes);
  await anon.post('/auth/request-code', { email: 'apitest.pending@connect.hku.hk' });
  const after = (await anon.get('/demo/codes')).body.codes;
  check('pending code listed unused', after[0].email === 'apitest.pending@connect.hku.hk' && after[0].used === false, after[0]);
}

// ───────────────────────── campus ─────────────────────────
section('campus');
const allAreas = (await alice.get('/campus/areas')).body.areas;
{
  const map = (await alice.get('/campus/map')).body;
  check('map', map.map.viewBox.length === 2 && map.buildings.length >= 1
    && map.buildings.every((b) => isLevel(b.level) && b.areaCount > 0 && b.floors.length > 0 && typeof b.hasLive === 'boolean'), map.buildings?.[0]);
  check('guest can browse the map', (await gina.get('/campus/map')).status === 200);
  check('map is the prototype drawing: 12 buildings with outlines', map.buildings.length === 12
    && map.buildings.every((b) => b.mapRect.points.length >= 3 && b.mapRect.w > 0 && b.mapRect.h > 0)
    && map.map.paths.some((s) => s.kind === 'road' && typeof s.d === 'string') && map.buildings.find((b) => b.id === 'main-library').mapRect.pin, map.map);
  check('map area counts add up', map.buildings.reduce((n, b) => n + b.areaCount, 0) === allAreas.length);
  check('map buildings carry a percentage and the walk from the starting point', map.buildings.every((b) => Number.isInteger(b.percent)
    && b.percent >= 10 && b.percent <= 90 && b.walk.minutes >= 1 && b.walk.label.startsWith('~')), map.buildings[0]);
  check('building percent = rounded mean of its areas', map.buildings.every((b) => {
    const own = allAreas.filter((a) => a.buildingId === b.id);
    return b.percent === Math.round(own.reduce((n, a) => n + a.crowd.percent, 0) / own.length);
  }));
  check('only Chi Wah has an indoor map', map.buildings.filter((b) => b.indoor).map((b) => b.id).join() === 'chi-wah'
    && allAreas.every((a) => a.indoor === (a.buildingId === 'chi-wah')));

  check('areas', allAreas.length > 0 && allAreas.every((a) => isLevel(a.crowd.level) && ['live', 'typical'].includes(a.crowd.source)));
  check('seeded reports make some areas live', allAreas.some((a) => a.crowd.source === 'live' && a.crowd.reportCount > 0 && a.crowd.noise));
  check('typical readings carry no reports', allAreas.filter((a) => a.crowd.source === 'typical')
    .every((a) => a.crowd.reportCount === 0 && a.crowd.newestMinutesAgo === null && a.crowd.noise === null));
  check('crowd percent: 10..90, and the level is the same mean rounded', allAreas.every((a) => Number.isInteger(a.crowd.percent)
    && a.crowd.percent >= 10 && a.crowd.percent <= 90 && Math.abs(a.crowd.percent - (a.crowd.level * 20 - 10)) <= 10), allAreas[0]?.crowd);
  check('typical readings: percent of the typical level', allAreas.filter((a) => a.crowd.source === 'typical')
    .every((a) => a.crowd.percent === a.crowd.level * 20 - 10));
  check('outlet counts are seeded for Chi Wah areas only', allAreas.every((a) => (a.buildingId === 'chi-wah'
    ? (a.outletsTotal === null) === !a.powerOutlets && (a.outletsTotal === null || (a.outletsFree >= 0 && a.outletsFree <= a.outletsTotal))
    : a.outletsTotal === null && a.outletsFree === null)));

  const inChiWah = (await alice.get('/campus/areas?buildingId=chi-wah')).body.areas;
  check('areas ?buildingId', inChiWah.length > 0 && inChiWah.every((a) => a.buildingId === 'chi-wah'));
  const canteens = (await alice.get('/campus/areas?type=canteen')).body.areas;
  check('areas ?type', canteens.length > 0 && canteens.every((a) => a.type === 'canteen'));
  expectError('areas ?type=bogus', await alice.get('/campus/areas?type=bogus'), 400, 'BAD_REQUEST');

  const building = (await alice.get('/campus/buildings/chi-wah')).body.building;
  check('building detail', building.id === 'chi-wah' && building.walkSteps.length > 0 && building.floorPlans.length === building.floors.length
    && building.floorPlans.every((f) => f.planViewBox.length === 2 && Array.isArray(f.fixtures) && f.areas.every((a) => a.rect && isLevel(a.crowd.level)))
    && building.floorPlans.reduce((n, f) => n + f.areas.length, 0) === building.areaCount, building);
  const photo = building.floorPlans[0];
  check('Chi Wah 1/F is the floor-plan picture with area outlines', photo.planImage === '/assets/campus/chi-wah-floor.jpg' && photo.areas.length >= 5
    && photo.areas.every((a) => a.points.length >= 3) && photo.areas.some((a) => a.id === 'chi-wah-1f-study-room-3')
    && building.floorPlans.slice(1).every((f) => f.planImage === null && f.areas.every((a) => a.points === null)), photo);
  check('building level = rounded mean of areas', building.level === Math.min(5, Math.max(1,
    Math.round(inChiWah.reduce((n, a) => n + a.crowd.level, 0) / inChiWah.length))));
  expectError('unknown building', await alice.get('/campus/buildings/nope'), 404, 'NOT_FOUND');

  const busiest = [...allAreas].sort((a, b) => b.crowd.level - a.crowd.level)[0];
  const detail = (await alice.get(`/campus/areas/${busiest.id}`)).body;
  check('area detail', detail.area.id === busiest.id && detail.area.typical.length === 15 && detail.area.typicalStartHour === 8
    && detail.area.currentHour >= 0 && detail.area.currentHour <= 23 && detail.area.rect, detail.area);
  check('area detail: walk from the starting point, quieter count, when it empties', detail.from.id === aliceUser.startingPointId
    && detail.walk.minutes >= 1 && (detail.area.emptiesAfterHour === null || (detail.area.emptiesAfterHour > 8 && detail.area.emptiesAfterHour <= 23))
    && detail.quieterCount === allAreas.filter((a) => a.indoor && a.id !== busiest.id && a.crowd.percent < busiest.crowd.percent
      && map.buildings.find((b) => b.id === a.buildingId).walk.minutes <= 10).length, detail);
  check('area detail myReport (hku, none yet)', detail.myReport && detail.myReport.lastReportedAt === null && detail.myReport.nextAllowedAt === null, detail.myReport);
  check('lessBusy: same type, lower, least busy first, max 3', detail.lessBusy.length <= 3
    && detail.lessBusy.every((a) => a.type === busiest.type && a.crowd.level < busiest.crowd.level)
    && detail.lessBusy.every((a, i, list) => i === 0 || list[i - 1].crowd.level <= a.crowd.level), detail.lessBusy);
  check('area detail myReport carries the daily cap', detail.myReport.pointsFromReportsToday === 0 && detail.myReport.dailyCap === 50, detail.myReport);
  const mine = (await alice.get('/campus/areas')).body.myReports;
  check('areas myReports (hku, none yet)', mine && mine.pointsFromReportsToday === 0 && mine.dailyCap === 50 && Object.keys(mine.cooldowns).length === 0, mine);
  check('areas myReports is null for guests', (await gina.get('/campus/areas')).body.myReports === null);
  check('demo info lists every area without a session', (await anon.get('/demo/info')).body.areas.length === allAreas.length);
  check('area detail myReport is null for guests', (await gina.get(`/campus/areas/${busiest.id}`)).body.myReport === null);
  expectError('unknown area', await alice.get('/campus/areas/nope'), 404, 'NOT_FOUND');

  const route = (await alice.get('/campus/areas/chi-wah-1f-study-room-3/route')).body;
  check('route from saved starting point', route.from.id === aliceUser.startingPointId && route.walk.minutes >= 1
    && route.walk.label.startsWith('~') && route.steps.length === building.walkSteps.length + 1
    && route.steps.at(-1) === `Go to ${route.area.floorLabel} · ${route.area.name}`, route);
  check('route arrival time = now + walk minutes', isIso(route.arrivesAt)
    && Math.abs(Date.parse(route.arrivesAt) - Date.now() - route.walk.minutes * 60_000) < 5 * 60_000, route.arrivesAt);
  const fromLibrary = (await alice.get('/campus/areas/chi-wah-1f-study-room-3/route?from=chi-wah')).body;
  check('route ?from', fromLibrary.from.id === 'chi-wah' && fromLibrary.walk.metres < route.walk.metres, fromLibrary.walk);
  expectError('route unknown from', await alice.get('/campus/areas/chi-wah-1f-study-room-3/route?from=nope'), 400, 'BAD_REQUEST');
  expectError('route unknown area', await alice.get('/campus/areas/nope/route'), 404, 'NOT_FOUND');
}

// ───────────────────────── reports ─────────────────────────
section('reports');
const ids = allAreas.map((a) => a.id);
const A = ids[0];
{
  expectError('guest cannot report', await gina.post('/reports', { areaId: A, level: 3, noise: 'quiet' }), 403, 'HKU_ONLY');
  expectError('guest cannot read latest', await gina.get(`/reports/latest?areaId=${A}`), 403, 'HKU_ONLY');
  for (const [name, body] of [
    ['missing areaId', { level: 3, noise: 'quiet' }],
    ['level 6', { areaId: A, level: 6, noise: 'quiet' }],
    ['level 2.5', { areaId: A, level: 2.5, noise: 'quiet' }],
    ['level as text', { areaId: A, level: '3', noise: 'quiet' }],
    ['bad noise', { areaId: A, level: 3, noise: 'deafening' }],
    ['note too long', { areaId: A, level: 3, noise: 'quiet', note: 'x'.repeat(141) }],
    ['note not text', { areaId: A, level: 3, noise: 'quiet', note: 5 }],
    ['not JSON', '{nope'],
  ]) expectError(`report: ${name}`, await alice.post('/reports', body), 400, 'BAD_REQUEST');
  expectError('report unknown area', await alice.post('/reports', { areaId: 'nope', level: 3, noise: 'quiet' }), 404, 'NOT_FOUND');
  check('rejected reports earn nothing', (await balanceOf(alice)) === 110);
  check('latest before any report is null', (await alice.get(`/reports/latest?areaId=${A}`)).body.result === null);

  const v0 = (await alice.get('/live')).body.version;
  const first = await alice.post('/reports', { areaId: A, level: 4, noise: 'loud', note: '  queue out the door  ' });
  const r = first.body;
  check('report accepted', first.status === 200 && r.pointsEarned === 10 && r.capReached === false && r.pointsFromReportsToday === 10
    && r.dailyCap === 50 && r.balance === 120 && r.report.areaId === A && r.report.level === 4 && r.report.noise === 'loud'
    && r.report.note === 'queue out the door' && isIso(r.report.createdAt) && typeof r.report.id === 'string'
    && r.area.id === A && r.area.crowd.source === 'live' && r.area.crowd.newestMinutesAgo === 0, r);
  check('report bumps live version', (await alice.get('/live')).body.version > v0);

  expectError('same area again', await alice.post('/reports', { areaId: A, level: 2, noise: 'quiet' }), 409, 'REPORT_TOO_SOON',
    (d) => isIso(d.nextAllowedAt) && Date.parse(d.nextAllowedAt) - Date.parse(r.report.createdAt) === 30 * 60_000);
  check('cooldown is per user', (await bob.post('/reports', { areaId: A, level: 4, noise: 'loud' })).status === 200);
  const mine = (await alice.get(`/campus/areas/${A}`)).body.myReport;
  check('area detail shows cooldown', mine.lastReportedAt === r.report.createdAt && isIso(mine.nextAllowedAt), mine);

  const latest = (await alice.get(`/reports/latest?areaId=${A}`)).body.result;
  check('latest result', latest.report.id === r.report.id && latest.pointsEarned === 10 && latest.balance === 120 && latest.area.id === A, latest);
  expectError('latest without areaId', await alice.get('/reports/latest'), 400, 'BAD_REQUEST');
  expectError('latest unknown area', await alice.get('/reports/latest?areaId=nope'), 404, 'NOT_FOUND');

  // Daily cap: reports 2-5 earn 10 each (total 50), the 6th counts but earns 0.
  let last;
  for (const areaId of ids.slice(1, 5)) last = (await alice.post('/reports', { areaId, level: 3, noise: 'moderate' })).body;
  check('5th report reaches the cap', last.pointsEarned === 10 && last.pointsFromReportsToday === 50 && last.capReached === true && last.balance === 160, last);
  const sixth = await alice.post('/reports', { areaId: ids[5], level: 3, noise: 'moderate' });
  check('6th report counts with 0 points', sixth.status === 200 && sixth.body.pointsEarned === 0 && sixth.body.capReached === true
    && sixth.body.pointsFromReportsToday === 50 && sixth.body.balance === 160 && sixth.body.area.crowd.source === 'live', sixth.body);
  check('latest after cap shows 0 earned', (await alice.get(`/reports/latest?areaId=${ids[5]}`)).body.result.pointsEarned === 0);

  const ledger = (await alice.get('/points/ledger')).body;
  const reportRows = ledger.entries.filter((e) => e.reason === 'report');
  check('ledger: 5 report rows, balance = sum', ledger.balance === 160 && reportRows.length === 5 && reportRows.every((e) => e.delta === 10)
    && ledger.entries.reduce((n, e) => n + e.delta, 0) === 160 && ledger.pointsFromReportsToday === 50, ledger);
  const firstRow = reportRows.at(-1);
  check('ledger label + ref', firstRow.ref === A && firstRow.label === `Report · ${allAreas[0].name}`, firstRow);
}

// ───────────────────────── demo simulate + outlier weighting ─────────────────────────
section('demo simulate');
{
  for (const [name, body] of [
    ['count 0', { count: 0 }], ['count 21', { count: 21 }], ['count 1.5', { count: 1.5 }], ['level 9', { level: 9 }], ['areaId not text', { areaId: 7 }],
  ]) expectError(`simulate: ${name}`, await anon.post('/demo/simulate', body), 400, 'BAD_REQUEST');
  expectError('simulate unknown area', await anon.post('/demo/simulate', { areaId: 'nope' }), 404, 'NOT_FOUND');

  const target = ids.at(-1);
  const v0 = (await anon.get('/live')).body.version;
  const sim = await anon.post('/demo/simulate', { areaId: target, count: 12, level: 5 });
  check('simulate on one area', sim.status === 200 && sim.body.created === 12 && sim.body.areas.length === 1 && sim.body.areas[0].id === target
    && sim.body.areas[0].crowd.level === 5 && sim.body.areas[0].crowd.source === 'live' && sim.body.areas[0].crowd.noise === 'loud', sim.body);
  check('simulate bumps live version', (await anon.get('/live')).body.version > v0);
  check('map reflects simulated reports', (await alice.get(`/campus/areas/${target}`)).body.area.crowd.level === 5);
  const down = (await anon.post('/demo/simulate', { areaId: target, count: 20, level: 1 })).body;
  check('simulating the other way moves the level down', down.areas[0].crowd.level < 5, down.areas[0].crowd);

  const spread = await anon.post('/demo/simulate', {});
  check('simulate defaults: 5 reports on random areas', spread.status === 200 && spread.body.created === 5
    && spread.body.areas.length >= 1 && spread.body.areas.length <= 5 && spread.body.areas.every((a) => a.crowd.source === 'live'), spread.body);

  // Outlier: on a quiet area with 4 simulated "2"s, one "5" is accepted but down-weighted x0.3:
  // (4*2 + 0.3*5) / 4.3 = 2.2 -> 2. Without the down-weighting it would be 13/5 = 2.6 -> 3.
  await anon.post('/demo/reset', { keepAccounts: true });
  const quiet = (await alice.get('/campus/areas')).body.areas.find((a) => a.crowd.source === 'typical');
  if (!quiet) console.log('  (skipped outlier check: every area has seeded reports)');
  else {
    await anon.post('/demo/simulate', { areaId: quiet.id, count: 4, level: 2 });
    const outlier = await bob.post('/reports', { areaId: quiet.id, level: 5, noise: 'loud' });
    check('outlier report is accepted and earns points', outlier.status === 200 && outlier.body.pointsEarned === 10, outlier.body);
    check('outlier is down-weighted, not dropped', outlier.body.area.crowd.level === 2 && outlier.body.area.crowd.reportCount === 5, outlier.body.area?.crowd);
  }
}

// ───────────────────────── reset keeping accounts ─────────────────────────
section('demo reset (keepAccounts)');
{
  const live = (await alice.get('/live')).body;
  check('accounts kept with a fresh welcome balance', live.userId === aliceUser.id && live.balance === 110 && live.walletActiveCount === 0, live);
  const ledger = (await alice.get('/points/ledger')).body;
  check('ledger reset to the welcome entry', ledger.entries.length === 1 && ledger.entries[0].reason === 'welcome' && ledger.pointsFromReportsToday === 0, ledger);
  check('guest balance stays 0', (await balanceOf(gina)) === 0);
  check('cooldowns are cleared', (await alice.get(`/campus/areas/${A}`)).body.myReport.lastReportedAt === null);
}

// ───────────────────────── rewards ─────────────────────────
section('rewards');
let voucher;
{
  const list = (await alice.get('/rewards')).body;
  check('reward list', list.balance === 110 && list.rewards.length === 4
    && list.rewards.every((r) => r.shortBy === Math.max(0, r.cost - 110) && r.nextAvailableAt === null && r.canRedeem === (r.cost <= 110)), list);
  const guestList = (await gina.get('/rewards')).body;
  check('guest sees rewards, cannot redeem', guestList.balance === 0 && guestList.rewards.every((r) => !r.canRedeem && r.shortBy === r.cost), guestList);
  const detail = (await alice.get('/rewards/cafe-voucher-20')).body;
  check('reward detail', detail.balance === 110 && detail.reward.id === 'cafe-voucher-20' && detail.reward.cost === 100 && detail.reward.canRedeem === true, detail);
  expectError('unknown reward', await alice.get('/rewards/nope'), 404, 'NOT_FOUND');

  const pricey = list.rewards.find((r) => r.cost > 110);
  const cheap = [...list.rewards].sort((a, b) => a.cost - b.cost)[0];
  expectError('guest cannot redeem', await gina.post(`/rewards/${cheap.id}/redeem`), 403, 'HKU_ONLY');
  expectError('redeem unknown reward', await alice.post('/rewards/nope/redeem'), 404, 'NOT_FOUND');
  expectError('not enough points', await alice.post(`/rewards/${pricey.id}/redeem`), 409, 'INSUFFICIENT_POINTS', (d) => d.shortBy === pricey.cost - 110);
  check('failed redeem changes nothing', (await balanceOf(alice)) === 110 && (await alice.get('/wallet')).body.items.length === 0);

  const before = Date.now();
  const redeem = await alice.post(`/rewards/${cheap.id}/redeem`);
  voucher = redeem.body.item;
  const validDays = (Date.parse(voucher?.validUntil) - Date.parse(voucher?.createdAt)) / 86_400_000;
  check('redeem creates a voucher', redeem.status === 200 && redeem.body.balance === 110 - cheap.cost && voucher.type === 'voucher'
    && voucher.sourceId === cheap.id && voucher.title === cheap.title && voucher.subtitle === cheap.subtitle && CODE_RE.test(voucher.code)
    && voucher.status === 'active' && voucher.bonusPoints === 0 && voucher.usedAt === null && validDays === 30
    && voucher.placeId === null && voucher.terms.length === 1, redeem.body);
  const row = (await alice.get('/points/ledger')).body.entries[0];
  check('redeem ledger row', row.reason === 'redeem' && row.delta === -cheap.cost && row.ref === voucher.id && row.label === `Redeemed · ${cheap.title}`, row);
  check('balance is ledger-derived', (await balanceOf(alice)) === 110 - cheap.cost);

  expectError('same reward within 7 days', await alice.post(`/rewards/${cheap.id}/redeem`), 409, 'REWARD_LIMIT',
    (d) => isIso(d.nextAvailableAt) && Math.abs(Date.parse(d.nextAvailableAt) - before - 7 * 86_400_000) < 60_000);
  const again = (await alice.get(`/rewards/${cheap.id}`)).body.reward;
  check('reward view shows the limit', again.canRedeem === false && isIso(again.nextAvailableAt) && again.shortBy === 0, again);
  check('limit is per user', (await bob.get(`/rewards/${cheap.id}`)).body.reward.canRedeem === true);
  check('limit did not charge twice', (await balanceOf(alice)) === 110 - cheap.cost);
}

// ───────────────────────── wallet ─────────────────────────
section('wallet');
{
  expectError('guest wallet', await gina.get('/wallet'), 403, 'HKU_ONLY');
  expectError('guest wallet item', await gina.get(`/wallet/${voucher.id}`), 403, 'HKU_ONLY');
  const items = (await alice.get('/wallet')).body.items;
  check('wallet lists the voucher', items.length === 1 && items[0].id === voucher.id && items[0].status === 'active', items);
  check('wallet item by id', (await alice.get(`/wallet/${voucher.id}`)).body.item.code === voucher.code);
  expectError("someone else's item", await bob.get(`/wallet/${voucher.id}`), 404, 'NOT_FOUND');
  expectError('unknown item', await alice.get('/wallet/nope'), 404, 'NOT_FOUND');
  check('live wallet count', (await alice.get('/live')).body.walletActiveCount === 1 && (await bob.get('/live')).body.walletActiveCount === 0);
}

// ───────────────────────── beyond: places ─────────────────────────
section('beyond places');
{
  const all = (await alice.get('/beyond/places')).body;
  const places = all.places;
  check('places from the saved starting point', all.startingPoint.id === aliceUser.startingPointId && places.length === 4);
  // Promoted places lead in catalogue order; the rest follow nearest first.
  const sortedLikeExplore = (list) => {
    const rest = list.filter((p) => !p.promoted);
    return list.every((p, i) => i === 0 || list[i - 1].promoted || !p.promoted)
      && rest.every((p, i) => i === 0 || rest[i - 1].walk.metres <= p.walk.metres);
  };
  check('promoted first, then nearest first', sortedLikeExplore(places)
    && places.map((p) => p.id).join() === 'foodstation,twenty-one-from-eight,tori-mama,po-kee', places.map((p) => p.id));
  check('place type on every place', places.every((p) => ['restaurant', 'cafe', 'drinks', 'library'].includes(p.placeType)));
  check('computed walk + open status', places.every((p) => p.walk.minutes === Math.max(1, Math.ceil(p.walk.metres / 75)) || Math.abs(p.walk.minutes - p.walk.metres / 75) <= 1)
    && places.every((p) => typeof p.open.isOpen === 'boolean' && /^(Open · closes |Closed)/.test(p.open.label)), places[0]);
  check('open flag matches label', places.every((p) => p.open.isOpen === p.open.label.startsWith('Open')));
  check('guest can browse places', (await gina.get('/beyond/places')).body.places.length === places.length);

  const food = (await alice.get('/beyond/places?tab=food')).body.places;
  const study = (await alice.get('/beyond/places?tab=study')).body.places;
  check('tabs', food.length > 0 && food.every((p) => p.kind === 'food') && study.every((p) => p.kind === 'study')
    && food.length + study.length === places.length && (await alice.get('/beyond/places?tab=all')).body.places.length === places.length);

  const burgers = (await alice.get('/beyond/places?q=BURGER')).body.places;
  check('search (case-insensitive, tags/category)', burgers.some((p) => p.id === 'foodstation') && burgers.length < places.length, burgers.map((p) => p.id));
  check('search by name', (await alice.get(`/beyond/places?q=${encodeURIComponent('  foodstation ')}`)).body.places.some((p) => p.id === 'foodstation'));
  check('search with no match is empty', (await alice.get('/beyond/places?q=zzzzqqq')).body.places.length === 0);

  for (const max of [5, 10, 15]) {
    const near = (await alice.get(`/beyond/places?maxWalk=${max}`)).body.places;
    check(`maxWalk=${max}`, near.every((p) => p.walk.minutes <= max) && near.length === places.filter((p) => p.walk.minutes <= max).length, near.map((p) => p.walk.minutes));
  }
  for (const budget of [50, 100, 200]) {
    const cheap = (await alice.get(`/beyond/places?budget=${budget}`)).body.places;
    check(`budget=${budget}`, cheap.every((p) => p.priceBand.max <= budget) && cheap.length === places.filter((p) => p.priceBand.max <= budget).length);
  }
  for (const type of ['restaurant', 'cafe', 'drinks', 'library']) {
    const typed = (await alice.get(`/beyond/places?type=${type}`)).body.places;
    check(`type=${type}`, typed.every((p) => p.placeType === type) && typed.length === places.filter((p) => p.placeType === type).length);
  }
  const inBand = { free: (b) => b.max === 0, le50: (b) => b.max <= 50, '51-100': (b) => b.min >= 51 && b.max <= 100, '101-200': (b) => b.min >= 101 && b.max <= 200 };
  for (const [price, test] of Object.entries(inBand)) {
    const priced = (await alice.get(`/beyond/places?price=${price}`)).body.places;
    check(`price=${price}`, priced.every((p) => test(p.priceBand)) && priced.length === places.filter((p) => test(p.priceBand)).length, priced.map((p) => p.id));
  }
  const withOffer = (await alice.get('/beyond/places?offer=1')).body.places;
  check('offer=1', withOffer.length === 3 && withOffer.every((p) => p.offer && p.offer.id && p.offer.chipLabel), withOffer.map((p) => p.offer));
  const wifi = (await alice.get('/beyond/places?wifi=1')).body.places;
  check('wifi=1', wifi.every((p) => p.wifi) && wifi.length === places.filter((p) => p.wifi).length);
  const power = (await alice.get('/beyond/places?power=1')).body.places;
  check('power=1', power.every((p) => p.powerOutlets) && power.length === places.filter((p) => p.powerOutlets).length);
  const combined = (await alice.get('/beyond/places?tab=food&budget=100&offer=1')).body.places;
  check('filters combine', combined.every((p) => p.kind === 'food' && p.priceBand.max <= 100 && p.offer));

  const fromKennedy = (await alice.get('/beyond/places?from=chi-wah')).body;
  check('?from uses another origin', fromKennedy.startingPoint.id === 'chi-wah'
    && sortedLikeExplore(fromKennedy.places)
    && fromKennedy.places.some((p) => p.walk.metres !== places.find((x) => x.id === p.id).walk.metres));
  await alice.put('/me/starting-point', { startingPointId: 'chi-wah' });
  check('saved starting point is the default origin', (await alice.get('/beyond/places')).body.startingPoint.id === 'chi-wah');
  await alice.put('/me/starting-point', { startingPointId: aliceUser.startingPointId });

  for (const query of ['tab=drinks', 'maxWalk=7', 'maxWalk=abc', 'budget=75', 'type=bar', 'price=cheap', 'offer=yes', 'wifi=2', 'power=on', 'from=nope']) {
    expectError(`places ?${query}`, await alice.get(`/beyond/places?${query}`), 400, 'BAD_REQUEST');
  }

  const detail = (await alice.get('/beyond/places/foodstation')).body;
  check('place detail', detail.place.id === 'foodstation' && detail.place.hours.length === 7 && detail.place.tags.length > 0
    && detail.place.description && detail.place.photos.length === 3 && detail.place.menuPhotos.length === 1 && detail.place.offerDetail?.id === 'foodstation-lunch' && detail.place.offerDetail.state === 'available'
    && detail.startingPoint.id === aliceUser.startingPointId && detail.place.walk.label.startsWith('~'), detail);
  check('place detail display fields', detail.place.detailLayout === 'venue' && detail.place.hoursRows.length === 2
    && detail.place.hoursRows[0].label === 'Monday–Saturday' && detail.place.streetName === 'Whitty Street'
    && detail.place.openriceMenuUrl.endsWith('/menus') && detail.place.directionsUrl.startsWith('https://www.google.com/maps/dir/?')
    && detail.place.directionsUrl.includes('travelmode=walking'), detail.place);
  const noOffer = places.find((p) => !p.offer);
  check('place without offer', (await alice.get(`/beyond/places/${noOffer.id}`)).body.place.offerDetail === null);
  const plain = (await alice.get('/beyond/places/tori-mama')).body.place;
  check('place with one photo and no menu photos', plain.photos.length === 1 && plain.photos[0] === plain.photo && plain.menuPhotos.length === 0
    && plain.detailLayout === 'place' && plain.shortAddress === '20 Whitty Street', plain);
  check('place detail ?from', (await alice.get('/beyond/places/foodstation?from=chi-wah')).body.startingPoint.id === 'chi-wah');
  expectError('unknown place', await alice.get('/beyond/places/nope'), 404, 'NOT_FOUND');
  expectError('place unknown from', await alice.get('/beyond/places/foodstation?from=nope'), 400, 'BAD_REQUEST');
}

// ───────────────────────── beyond: offers ─────────────────────────
section('offers');
let coupon;
{
  const offers = (await alice.get('/offers')).body.offers;
  check('offers available to HKU members', offers.length === 3 && offers.every((o) => o.state === 'available' && o.walletItemId === null && o.placeName && o.bonusPoints === 20), offers);
  check('offers locked for guests', (await gina.get('/offers')).body.offers.every((o) => o.state === 'locked'));
  check('offer locked for guest (detail)', (await gina.get('/offers/foodstation-lunch')).body.offer.state === 'locked');
  expectError('unknown offer', await alice.get('/offers/nope'), 404, 'NOT_FOUND');
  expectError('guest cannot claim', await gina.post('/offers/foodstation-lunch/claim'), 403, 'HKU_ONLY');
  expectError('claim unknown offer', await alice.post('/offers/nope/claim'), 404, 'NOT_FOUND');

  const offer = offers.find((o) => o.id === 'foodstation-lunch');
  const balance0 = await balanceOf(alice);
  const claim = await alice.post('/offers/foodstation-lunch/claim');
  coupon = claim.body.item;
  check('claim creates a coupon', claim.status === 200 && coupon.type === 'coupon' && coupon.sourceId === offer.id && coupon.title === offer.title
    && coupon.subtitle === offer.placeName && coupon.placeId === offer.placeId && coupon.placeName === offer.placeName && coupon.bonusPoints === 20
    && CODE_RE.test(coupon.code) && coupon.status === 'active' && coupon.validUntil === new Date(`${offer.validUntil}T23:59:59.999+08:00`).toISOString()
    && coupon.terms.length === offer.terms.length && claim.body.offer.state === 'in_wallet' && claim.body.offer.walletItemId === coupon.id, claim.body);
  check('claiming is free', (await balanceOf(alice)) === balance0);
  expectError('claim twice', await alice.post('/offers/foodstation-lunch/claim'), 409, 'ALREADY_CLAIMED', (d) => d.walletItemId === coupon.id);
  check('offer shows in_wallet', (await alice.get('/offers/foodstation-lunch')).body.offer.state === 'in_wallet');
  check('place detail carries the offer state', (await alice.get('/beyond/places/foodstation')).body.place.offerDetail.walletItemId === coupon.id);
  check('claim is per user', (await bob.get('/offers/foodstation-lunch')).body.offer.state === 'available');
  const items = (await alice.get('/wallet')).body.items;
  check('wallet newest first', items.length === 2 && items[0].id === coupon.id && items[1].id === voucher.id, items.map((i) => i.id));
}

// ───────────────────────── staff ─────────────────────────
section('staff');
{
  expectError('wrong PIN', await anon.post('/staff/pin', { pin: '0000' }), 401, 'INVALID_PIN');
  expectError('missing PIN', await anon.post('/staff/pin', {}), 401, 'INVALID_PIN');
  const pin = await anon.post('/staff/pin', { pin: PIN });
  check('right PIN', pin.status === 200 && pin.body.ok === true, pin);

  expectError('lookup wrong PIN', await anon.post('/staff/lookup', { pin: '1', code: coupon.code }), 401, 'INVALID_PIN');
  expectError('redeem wrong PIN', await anon.post('/staff/redeem', { pin: '1', code: coupon.code }), 401, 'INVALID_PIN');
  expectError('redeem without PIN', await anon.post('/staff/redeem', { code: coupon.code }), 401, 'INVALID_PIN');
  expectError('lookup without code', await anon.post('/staff/lookup', { pin: PIN }), 400, 'BAD_REQUEST');
  expectError('redeem with empty code', await anon.post('/staff/redeem', { pin: PIN, code: '  ' }), 400, 'BAD_REQUEST');
  expectError('lookup unknown code', await anon.post('/staff/lookup', { pin: PIN, code: 'UNIGO-ZZZZ-ZZZZ' }), 404, 'NOT_FOUND');
  expectError('redeem unknown code', await anon.post('/staff/redeem', { pin: PIN, code: 'garbage' }), 404, 'NOT_FOUND');
  check('wrong PIN did not redeem', (await alice.get(`/wallet/${coupon.id}`)).body.item.status === 'active');

  const sloppy = coupon.code.toLowerCase().replaceAll('-', ' ');
  const lookup = await anon.post('/staff/lookup', { pin: PIN, code: sloppy });
  check('lookup (any case, no dashes)', lookup.status === 200 && lookup.body.item.code === coupon.code && lookup.body.item.status === 'active'
    && lookup.body.item.holderName === 'Alice' && lookup.body.item.type === 'coupon' && lookup.body.item.title === coupon.title
    && lookup.body.item.placeName === coupon.placeName && lookup.body.item.usedAt === null && lookup.body.item.bonusPoints === 20, lookup.body);

  const balance0 = await balanceOf(alice);
  const v0 = (await alice.get('/live')).body.version;
  const redeem = await anon.post('/staff/redeem', { pin: PIN, code: coupon.code });
  check('redeem coupon', redeem.status === 200 && redeem.body.alreadyUsed === false && redeem.body.item.status === 'used' && isIso(redeem.body.item.usedAt), redeem.body);
  check('coupon bonus +20 to the holder', (await balanceOf(alice)) === balance0 + 20);
  const row = (await alice.get('/points/ledger')).body.entries[0];
  check('coupon_used ledger row', row.reason === 'coupon_used' && row.delta === 20 && row.ref === coupon.id && row.label === `Coupon used · ${coupon.title}`, row);
  const live = (await alice.get('/live')).body;
  check('redeem bumps version, wallet count drops', live.version > v0 && live.walletActiveCount === 1, live);
  const pass = (await alice.get(`/wallet/${coupon.id}`)).body.item;
  check('pass flips to used', pass.status === 'used' && pass.usedAt === redeem.body.item.usedAt, pass);
  const offer = (await alice.get('/offers/foodstation-lunch')).body.offer;
  check('offer state used', offer.state === 'used' && offer.walletItemId === coupon.id, offer);
  expectError('used offer cannot be claimed again', await alice.post('/offers/foodstation-lunch/claim'), 409, 'ALREADY_CLAIMED');

  const repeat = await anon.post('/staff/redeem', { pin: PIN, code: sloppy });
  check('redeem is idempotent', repeat.status === 200 && repeat.body.alreadyUsed === true && repeat.body.item.status === 'used'
    && repeat.body.item.usedAt === redeem.body.item.usedAt, repeat.body);
  check('no second bonus', (await balanceOf(alice)) === balance0 + 20
    && (await alice.get('/points/ledger')).body.entries.filter((e) => e.reason === 'coupon_used').length === 1);
  check('lookup shows used', (await anon.post('/staff/lookup', { pin: PIN, code: coupon.code })).body.item.status === 'used');

  const voucherRedeem = await anon.post('/staff/redeem', { pin: PIN, code: voucher.code });
  check('redeem voucher: no bonus', voucherRedeem.status === 200 && voucherRedeem.body.alreadyUsed === false && (await balanceOf(alice)) === balance0 + 20, voucherRedeem.body);

  // Holder without a display name is shown as "Student".
  const bobCoupon = (await bob.post('/offers/twenty-one-coffee/claim')).body.item;
  check('holder without a name', (await anon.post('/staff/lookup', { pin: PIN, code: bobCoupon.code })).body.item.holderName === 'Student');
}

// ───────────────────────── time travel (needs the dev server's test clock) ─────────────────────────
// `npm run dev:api` starts the Worker with TEST_CLOCK=1, which lets a request set its own clock with
// the X-UniGo-Test-Now header. Production never has that variable, so the header is ignored there.
const DAY = 86_400_000;
const future = client();
future.clock = Date.now() + 2 * DAY;
const clockWorks = Math.abs(Date.parse((await future.get('/live')).body.serverTime) - future.clock) < 1000;
if (clockWorks) {
  section('time travel: cooldown, daily cap, weekly limit, expiry, ended offer');
  const t0 = Date.now();
  const tim = client();
  await tim.signIn('tim@connect.hku.hk', 'Tim');

  // Report cooldown ends after 30 minutes.
  const area = 'chi-wah-1f-study-room-3';
  const report = { areaId: area, level: 3, noise: 'moderate' };
  check('first report', (await tim.post('/reports', report)).status === 200);
  tim.clock = t0 + 29 * 60_000;
  expectError('29 min later: still too soon', await tim.post('/reports', report), 409, 'REPORT_TOO_SOON');
  check('areas list carries the cooldown', isIso((await tim.get('/campus/areas')).body.myReports.cooldowns[area]));
  tim.clock = t0 + 31 * 60_000;
  check('31 min later: cooldown gone from the list', !(area in (await tim.get('/campus/areas')).body.myReports.cooldowns));
  const again = await tim.post('/reports', report);
  check('31 min later: accepted, +10', again.status === 200 && again.body.pointsEarned === 10 && again.body.balance === 130, again.body);

  // The daily cap is per Hong Kong day.
  tim.clock = t0 + DAY + 3600_000;
  check('next day: points from reports start at 0', (await tim.get('/campus/areas')).body.myReports.pointsFromReportsToday === 0);

  // Reward limit lifts after 7 days.
  tim.clock = t0;
  const voucher = (await tim.post('/rewards/printing-credit-10/redeem')).body.item;
  check('redeem printing credit', CODE_RE.test(voucher?.code ?? ''), voucher);
  tim.clock = t0 + 6 * DAY;
  expectError('6 days later: still limited', await tim.post('/rewards/printing-credit-10/redeem'), 409, 'REWARD_LIMIT', (d) => isIso(d.nextAvailableAt));
  tim.clock = t0 + 7 * DAY + 60_000;
  const second = await tim.post('/rewards/printing-credit-10/redeem');
  check('7 days later: can redeem again', second.status === 200 && second.body.balance === 130 - 120, second.body);

  // Voucher expires 30 days after it was redeemed.
  tim.clock = t0 + 29 * DAY;
  check('day 29: voucher still active', (await tim.get(`/wallet/${voucher.id}`)).body.item.status === 'active');
  const staffLater = client();
  staffLater.clock = t0 + 30 * DAY - 3600_000;
  check('staff lookup before expiry', (await staffLater.post('/staff/lookup', { pin: PIN, code: voucher.code })).body.item.status === 'active');
  staffLater.clock = t0 + 30 * DAY + 60_000;
  check('staff lookup after expiry', (await staffLater.post('/staff/lookup', { pin: PIN, code: voucher.code })).body.item.status === 'expired');
  expectError('redeem expired voucher', await staffLater.post('/staff/redeem', { pin: PIN, code: voucher.code }), 409, 'ITEM_EXPIRED');

  // Offers end after their last day (Hong Kong time). Sessions last 30 days, so sign in at that time.
  const offers = (await tim.get('/offers')).body.offers;
  const offer = offers.find((o) => o.id === 'tori-mama-side') ?? offers[0];
  const lastDay = Date.parse(`${offer.validUntil}T23:59:59.999+08:00`);
  tim.clock = lastDay - 60_000;
  await tim.signIn('tim@connect.hku.hk');
  const claimed = await tim.post(`/offers/${offer.id}/claim`);
  check('claim on the last day', claimed.status === 200 && Date.parse(claimed.body.item.validUntil) === lastDay, claimed.body);
  tim.clock = lastDay + 60_000;
  const item = (await tim.get(`/wallet/${claimed.body.item.id}`)).body.item;
  check('coupon expires with the offer', item.status === 'expired', item);
  check('expired item is not counted as active', (await tim.get('/live')).body.walletActiveCount === 0);
  const ended = (await tim.get(`/offers/${offer.id}`)).body.offer;
  check('offer state ended (claimed, never used)', ended.state === 'ended' && ended.walletItemId === null, ended);
  expectError('expired coupon still counts as claimed', await tim.post(`/offers/${offer.id}/claim`), 409, 'ALREADY_CLAIMED');

  const late = client();
  late.clock = lastDay + 60_000;
  await late.signIn('late@connect.hku.hk', 'Late');
  check('ended offer for a new user', (await late.get(`/offers/${offer.id}`)).body.offer.state === 'ended');
  expectError('claim after the end', await late.post(`/offers/${offer.id}/claim`), 409, 'OFFER_ENDED');
  check('nothing was added to the wallet', (await late.get('/wallet')).body.items.length === 0);
} else {
  console.log('• time travel: skipped (the server ignores X-UniGo-Test-Now; start it with `npm run dev:api`)');
}

// ───────────────────────── pair devices ─────────────────────────
section('pair devices');
{
  const dev = (name) => `apitest-${name}-${Date.now().toString(36)}`;
  const pairCode = () => String(Math.floor(100000 + Math.random() * 900000));
  const q = (m, after) => `/pair/events?pairId=${m.pairId}&deviceId=${m.deviceId}&after=${after}`;

  // Signed-in device first, signed-out device second: the joiner becomes the same user.
  const phone = client();
  const screen = client();
  const stranger = client();
  const me = await phone.signIn('pairphone@connect.hku.hk', 'Pair Phone');
  const code = pairCode();
  const a = { deviceId: dev('a') };
  const b = { deviceId: dev('b') };

  expectError('join needs a 6-digit number', await phone.post('/pair/join', { code: '12', deviceId: a.deviceId }), 400, 'BAD_REQUEST');
  expectError('join needs a device id', await phone.post('/pair/join', { code }), 400, 'BAD_REQUEST');

  const opened = await phone.post('/pair/join', { code, ...a });
  check('first device waits', opened.status === 200 && opened.body.status === 'waiting' && isIso(opened.body.expiresAt) && opened.body.user.id === me.id, opened);
  a.pairId = opened.body.pairId;
  const again = await phone.post('/pair/join', { code, ...a });
  check('same device, same number -> same waiting room', again.body.pairId === a.pairId && again.body.status === 'waiting', again);
  const waiting = await phone.get(q(a, -1));
  check('waiting poll', waiting.status === 200 && waiting.body.status === 'waiting' && waiting.body.peerUserId === null && waiting.body.peerSeenMsAgo === null, waiting);
  expectError('no events before the other device joins', await phone.post('/pair/events', { ...a, events: [{ t: 'hb', path: '/', inputMsAgo: null }] }), 400, 'BAD_REQUEST');

  const joined = await screen.post('/pair/join', { code, ...b });
  check('second device joins and is signed in as the first', joined.status === 200 && joined.body.status === 'paired' && joined.body.pairId === a.pairId
    && joined.body.expiresAt === null && joined.body.user?.id === me.id, joined);
  b.pairId = joined.body.pairId;
  check('the joiner now has a session', (await screen.get('/me')).body.user?.id === me.id);
  expectError('a third device cannot use the number', await stranger.post('/pair/join', { code, deviceId: dev('c') }), 409, 'PAIR_CODE_IN_USE');
  expectError('a non-member cannot read the room', await stranger.get(q({ pairId: a.pairId, deviceId: dev('c') }, -1)), 410, 'PAIR_GONE');

  // Events: each device gets the other's, after its cursor, in order.
  const start = (await screen.get(q(b, -1))).body;
  check('paired poll', start.status === 'paired' && start.events.length === 0 && start.peerUserId === me.id && start.peerSeenMsAgo >= 0, start);
  const e1 = { t: 'nav', path: '/campus', kind: 'push', delta: 1 };
  const e2 = { t: 'write', method: 'POST', path: '/api/reports', body: '{}', status: 200, json: { ok: true } };
  check('send events', (await phone.post('/pair/events', { ...a, events: [e1, e2] })).body.ok === true);
  const got = (await screen.get(q(b, start.cursor))).body;
  check('the other device receives them in order', got.events.length === 2 && got.events[0].path === '/campus' && got.events[1].json.ok === true && got.cursor > start.cursor, got);
  check('nothing new after the cursor', (await screen.get(q(b, got.cursor))).body.events.length === 0);
  check('a device does not get its own events back', (await phone.get(q(a, 0))).body.events.length === 0);
  expectError('events must be objects with a type', await phone.post('/pair/events', { ...a, events: ['x'] }), 400, 'BAD_REQUEST');

  // Sign-in on one device after pairing: the other adopts it.
  check('adopt is a no-op for the same user', (await screen.post('/pair/adopt', b)).body.user?.id === me.id);
  await screen.post('/auth/signout');
  check('signed out', (await screen.get('/me')).body.user === null);
  check('adopt signs the device in as the other one', (await screen.post('/pair/adopt', b)).body.user?.id === me.id && (await screen.get('/me')).body.user?.id === me.id);

  // Unpair ends the room for both.
  check('leave', (await screen.post('/pair/leave', b)).body.ok === true);
  expectError('room is gone for the other device', await phone.get(q(a, -1)), 410, 'PAIR_GONE');
  expectError('and for sending', await phone.post('/pair/events', { ...a, events: [e1] }), 410, 'PAIR_GONE');
  check('leave again is fine', (await phone.post('/pair/leave', a)).body.ok === true);
  check('the number is free again', (await stranger.post('/pair/join', { code, deviceId: dev('c') })).body.status === 'waiting');

  // Signed-out device first, signed-in device second: the first one adopts.
  const tv = client();
  const code2 = pairCode();
  const t = { deviceId: dev('t') };
  const p = { deviceId: dev('p') };
  t.pairId = (await tv.post('/pair/join', { code: code2, ...t })).body.pairId;
  const second = await phone.post('/pair/join', { code: code2, ...p });
  p.pairId = second.body.pairId;
  check('signed-in joiner keeps its user', second.body.status === 'paired' && second.body.user?.id === me.id, second);
  check('the waiting device sees who joined', (await tv.get(q(t, -1))).body.peerUserId === me.id);
  check('and adopts the session', (await tv.post('/pair/adopt', t)).body.user?.id === me.id && (await tv.get('/me')).body.user?.id === me.id);

  // Both signed in as different people: the second device takes the first one's user.
  const other = client();
  const them = await other.signIn('pairother@connect.hku.hk', 'Pair Other');
  const code3 = pairCode();
  const o = { deviceId: dev('o') };
  await phone.post('/pair/join', { code: code3, deviceId: p.deviceId }); // also ends the phone's previous room
  expectError('joining a new number ended the old room', await tv.get(q(t, -1)), 410, 'PAIR_GONE');
  const third = await other.post('/pair/join', { code: code3, ...o });
  check('second device adopts the first device\'s user', third.body.user?.id === me.id && them.id !== me.id && (await other.get('/me')).body.user?.id === me.id, third);

  if (clockWorks) {
    // Waiting rooms last 2 minutes; paired rooms 6 hours without activity.
    const late = client();
    const code4 = pairCode();
    const w = { deviceId: dev('w') };
    const t0 = Date.now() + 86_400_000;
    late.clock = t0;
    w.pairId = (await late.post('/pair/join', { code: code4, ...w })).body.pairId;
    late.clock = t0 + 119_000;
    check('still waiting after 1:59', (await late.get(q(w, -1))).body.status === 'waiting');
    late.clock = t0 + 121_000;
    expectError('waiting room expires after 2 minutes', await late.get(q(w, -1)), 410, 'PAIR_GONE');
    const fresh = await late.post('/pair/join', { code: code4, ...w });
    check('the expired number opens a new room', fresh.body.status === 'waiting' && fresh.body.pairId !== w.pairId, fresh);
    w.pairId = fresh.body.pairId;
    const x = { deviceId: dev('x'), pairId: w.pairId };
    const partner = client();
    partner.clock = late.clock;
    check('partner joins', (await partner.post('/pair/join', { code: code4, deviceId: x.deviceId })).body.status === 'paired');
    late.clock = partner.clock = t0 + 121_000 + 5 * 3_600_000;
    check('alive after 5 hours', (await late.get(q(w, -1))).body.status === 'paired');
    check('activity extends the room', (await late.post('/pair/events', { ...w, events: [e1] })).body.ok === true);
    late.clock = partner.clock = t0 + 121_000 + 10 * 3_600_000;
    check('still alive 5 hours after the last action', (await partner.get(q(x, -1))).body.status === 'paired');
    await late.post('/pair/events', { ...w, events: [{ t: 'hb', path: '/', inputMsAgo: null }] });
    late.clock = partner.clock = t0 + 121_000 + 11.5 * 3_600_000;
    expectError('heartbeats alone do not keep it alive past 6 hours', await partner.get(q(x, -1)), 410, 'PAIR_GONE');
  }
}

// ───────────────────────── automatic demo entry ─────────────────────────
section('auth demo (one-tap entry)');
{
  const visitor = client();
  const codesBefore = (await anon.get('/demo/codes')).body.codes.length;
  const versionBefore = (await anon.get('/live')).body.version;
  const entered = await visitor.post('/auth/demo');
  const user = entered.body?.user;
  check('creates a fresh HKU account named Student', entered.status === 200 && entered.body.isNewUser === true && user.role === 'hku'
    && user.displayName === 'Student' && /^demo-[0-9a-f]{8}@connect\.hku\.hk$/.test(user.email) && user.startingPointId === 'hku-mtr-b1'
    && isIso(user.createdAt), entered);
  check('the session cookie signs the visitor in', (await visitor.get('/me')).body.user?.id === user.id);
  const ledger = (await visitor.get('/points/ledger')).body;
  check('welcome bonus granted once', (await balanceOf(visitor)) === 110 && ledger.entries.length === 1 && ledger.entries[0].delta === 110, ledger);
  check('bumps the live version', (await anon.get('/live')).body.version > versionBefore);
  check('no sign-in code is involved', (await anon.get('/demo/codes')).body.codes.length === codesBefore);
  check('HKU features are open', (await visitor.get('/rewards')).status === 200 && (await visitor.get('/wallet')).body.items.length === 0);

  const again = await visitor.post('/auth/demo');
  check('already signed in: same account, nothing new', again.status === 200 && again.body.isNewUser === false && again.body.user.id === user.id
    && (await balanceOf(visitor)) === 110, again);
  const other = await client().post('/auth/demo');
  check('another visitor gets another account', other.status === 200 && other.body.user.id !== user.id && other.body.user.email !== user.email, other);

  await visitor.post('/auth/signout');
  check('sign-out ends the demo session', (await visitor.get('/me')).body.user === null);
  const fresh = await visitor.post('/auth/demo');
  check('entering again after sign-out starts a new account', fresh.body.isNewUser === true && fresh.body.user.id !== user.id, fresh);
}

// ───────────────────────── full reset ─────────────────────────
section('demo reset (full)');
{
  const reset = await anon.post('/demo/reset');
  check('full reset ok', reset.status === 200 && reset.body.ok === true, reset);
  const live = (await alice.get('/live')).body;
  check('everyone is signed out', live.userId === null && live.balance === 0 && (await alice.get('/me')).body.user === null, live);
  expectError('old session no longer works', await alice.get('/wallet'), 401, 'UNAUTHENTICATED');
  const info = (await anon.get('/demo/info')).body;
  check('data is back to the seed', info.counts.users === 0 && info.counts.walletItems === 0 && info.counts.reports > 0 && info.seededAt === reset.body.seededAt, info);
  check('codes cleared', (await anon.get('/demo/codes')).body.codes.length === 0);
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}
