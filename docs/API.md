# UniGo HTTP API

The contract between `src/web` and `src/worker`. Type names refer to `src/shared/types.ts`; rules and numbers come from `docs/DECISIONS.md` and `src/shared/constants.ts`. The typed client for every endpoint is `src/web/api.ts`.

## Conventions

- Base path `/api`. JSON in, JSON out (`Content-Type: application/json`). Responses are `Cache-Control: no-store`.
- **Auth** is the httpOnly cookie `unigo_session` (30 days, `SameSite=Lax`), set by `POST /api/auth/verify` or `POST /api/auth/demo`. The browser sends it automatically; the client uses `credentials: 'same-origin'`.
- **Access levels** used below:
  - `public` — no session needed.
  - `user` — any signed-in user (HKU or guest). Otherwise `401 UNAUTHENTICATED`.
  - `hku` — signed-in HKU member. Signed out: `401 UNAUTHENTICATED`; guest: `403 HKU_ONLY`.
  - `pin` — body carries the staff PIN (demo PIN `2580`). Wrong or missing: `401 INVALID_PIN`. No session needed.
- **Timestamps** are ISO 8601 UTC strings. "Today" and hours are Hong Kong time (UTC+8).
- **Live updates**: every write that changes what a client shows bumps a global `version` (`bumpVersion(db)` in the worker). Clients poll `GET /api/live` every 2.5 s and refetch when `version` changes.
- **Test clock** (local development only): `npm run dev:api` starts the Worker with the variable `TEST_CLOCK=1`. Only then, a request may carry `X-UniGo-Test-Now: <ms since epoch>` to set its own clock, which is how `tests/api/run.mjs` checks cooldowns, the weekly limit, expiry and ended offers. `wrangler.jsonc` does not define the variable, so the deployed Worker ignores the header.
- **Catalogue data** (buildings, areas, rewards, places, offers, starting points) comes from `seed/*.json` via `src/worker/catalog.ts`. Mutable state is in SQLite (`src/worker/db.ts`).

### Errors

Every non-2xx response has the body `ApiErrorBody`:

```json
{ "error": { "code": "REPORT_TOO_SOON", "message": "You reported this area recently", "details": { "nextAllowedAt": "2026-11-16T03:10:00.000Z" } } }
```

`message` is written for the user and can be shown as is. `details` is optional and only present where listed below.

| Code | HTTP | Meaning |
|---|---|---|
| `BAD_REQUEST` | 400 | Malformed or invalid body / query / params |
| `INVALID_CODE` | 400 | Wrong sign-in code |
| `CODE_EXPIRED` | 400 | Sign-in code older than 10 min, or none pending |
| `UNAUTHENTICATED` | 401 | No valid session |
| `INVALID_PIN` | 401 | Wrong staff PIN |
| `HKU_ONLY` | 403 | Guest tried an HKU-member action |
| `NOT_FOUND` | 404 | Unknown id, code or endpoint |
| `REPORT_TOO_SOON` | 409 | Same user and area within 30 min. `details.nextAllowedAt` |
| `INSUFFICIENT_POINTS` | 409 | Balance below reward cost. `details.shortBy` |
| `REWARD_LIMIT` | 409 | Reward already redeemed in the last 7 days. `details.nextAvailableAt` |
| `ALREADY_CLAIMED` | 409 | Offer already claimed by this user. `details.walletItemId` |
| `OFFER_ENDED` | 409 | Offer is past its `validUntil` date |
| `ITEM_EXPIRED` | 409 | Wallet item is past `validUntil` (staff redeem) |
| `TOO_MANY_ATTEMPTS` | 429 | 5 wrong sign-in codes; request a new one |
| `PAIR_CODE_IN_USE` | 409 | Pairing number belongs to a room that already has two devices |
| `PAIR_GONE` | 410 | Pairing ended (unpaired, expired) or unknown |
| `INTERNAL` | 500 | Unexpected server error |
| `NOT_IMPLEMENTED` | 501 | Route stub not filled in yet |

In worker code: `throw new ApiError(code, message, details?)` from `src/worker/http.ts`.

## Endpoint index

| Method | Path | Access | Response | Module |
|---|---|---|---|---|
| POST | `/api/auth/request-code` | public | `RequestCodeResponse` | auth |
| POST | `/api/auth/verify` | public | `VerifyCodeResponse` | auth |
| POST | `/api/auth/demo` | public | `VerifyCodeResponse` | auth |
| POST | `/api/auth/signout` | public | `OkResponse` | auth |
| GET | `/api/me` | public | `MeResponse` | auth |
| PATCH | `/api/me` | user | `UserResponse` | auth |
| GET | `/api/live` | public | `LiveResponse` | auth |
| GET | `/api/points/ledger` | user | `LedgerResponse` | auth |
| GET | `/api/starting-points` | user | `StartingPointsResponse` | auth |
| PUT | `/api/me/starting-point` | user | `UserResponse` | auth |
| GET | `/api/campus/map` | user | `CampusMapResponse` | campus |
| GET | `/api/campus/areas` | user | `AreasResponse` | campus |
| GET | `/api/campus/buildings/:buildingId` | user | `BuildingDetailResponse` | campus |
| GET | `/api/campus/areas/:areaId` | user | `AreaDetailResponse` | campus |
| GET | `/api/campus/areas/:areaId/route` | user | `RouteResponse` | campus |
| POST | `/api/reports` | hku | `SubmitReportResponse` | reports |
| GET | `/api/reports/latest` | hku | `LatestReportResponse` | reports |
| GET | `/api/rewards` | user | `RewardsResponse` | rewards |
| GET | `/api/rewards/:rewardId` | user | `RewardDetailResponse` | rewards |
| POST | `/api/rewards/:rewardId/redeem` | hku | `RedeemRewardResponse` | rewards |
| GET | `/api/wallet` | hku | `WalletResponse` | wallet |
| GET | `/api/wallet/:itemId` | hku | `WalletItemResponse` | wallet |
| GET | `/api/beyond/places` | user | `PlacesResponse` | beyond |
| GET | `/api/beyond/places/:placeId` | user | `PlaceDetailResponse` | beyond |
| GET | `/api/offers` | user | `OffersResponse` | beyond |
| GET | `/api/offers/:offerId` | user | `OfferResponse` | beyond |
| POST | `/api/offers/:offerId/claim` | hku | `ClaimOfferResponse` | beyond |
| POST | `/api/staff/pin` | pin | `OkResponse` | staff |
| POST | `/api/staff/lookup` | pin | `StaffLookupResponse` | staff |
| POST | `/api/staff/redeem` | pin | `StaffRedeemResponse` | staff |
| GET | `/api/demo/info` | public | `DemoInfoResponse` | demo |
| GET | `/api/demo/codes` | public | `DemoCodesResponse` | demo |
| POST | `/api/demo/reset` | public | `DemoResetResponse` | demo |
| POST | `/api/demo/simulate` | public | `DemoSimulateResponse` | demo |
| POST | `/api/pair/join` | public | `PairJoinResponse` | pair |
| GET | `/api/pair/events` | pair member | `PairEventsResponse` | pair |
| POST | `/api/pair/events` | pair member | `OkResponse` | pair |
| POST | `/api/pair/adopt` | pair member | `PairAdoptResponse` | pair |
| POST | `/api/pair/leave` | pair member | `OkResponse` | pair |

"Module" is the file `src/worker/routes/<module>.ts`. Every endpoint is implemented and covered by `npm run test:api`.

---

## Auth and account (`routes/auth.ts`, implemented)

### POST `/api/auth/request-code` — public
Body `RequestCodeRequest` `{ email }`. Email is trimmed and lower-cased.
Returns `RequestCodeResponse` `{ email, role, expiresAt, demoCode }`. No email is sent: `demoCode` is the 6-digit code, shown on the Verify screen as a "Simulated email". Calling again (resend) replaces the previous unused code. Codes last 10 minutes.
Errors: `BAD_REQUEST` (invalid email).

### POST `/api/auth/verify` — public
Body `VerifyCodeRequest` `{ email, code }`.
Returns `VerifyCodeResponse` `{ user, isNewUser }` and sets the session cookie. First sign-in creates the account: role from the email domain (`@connect.hku.hk` / `@hku.hk` -> `hku`, else `guest`), `displayName: null`, default starting point `hku-mtr-b1`, and for HKU members a +110 `welcome` ledger entry. The client sends users with `displayName === null` to `/setup`.
Errors: `BAD_REQUEST` (email invalid, code not 6 digits), `INVALID_CODE`, `CODE_EXPIRED`, `TOO_MANY_ATTEMPTS`.

### POST `/api/auth/demo` — public
No body. The one-tap entry the web app uses for every visitor who is not signed in (`src/web/session.tsx`; skipped once the browser has signed out, see `docs/ROUTES.md` "Entry").
- Not signed in: creates a new HKU account with email `demo-<8 hex>@connect.hku.hk`, `displayName: "Student"`, the default starting point `hku-mtr-b1` and the +110 `welcome` ledger entry, sets the session cookie, bumps `version`. Returns `VerifyCodeResponse` `{ user, isNewUser: true }`. No sign-in code is created.
- Already signed in: changes nothing and returns `{ user, isNewUser: false }` for the current user.

No errors. Every call from a signed-out browser makes another account; `/api/demo/reset` (without `keepAccounts`) removes them.

### POST `/api/auth/signout` — public
No body. Deletes the session, clears the cookie. Returns `OkResponse`.

### GET `/api/me` — public
Returns `MeResponse` `{ user: User | null }`. Never 401.

### PATCH `/api/me` — user
Body `UpdateMeRequest` `{ displayName }` (1–30 characters after trimming). Returns `UserResponse`.
Errors: `UNAUTHENTICATED`, `BAD_REQUEST`.

### GET `/api/live` — public
Returns `LiveResponse` `{ version, balance, walletActiveCount, userId, serverTime }`. Signed out or guest: `balance` 0, `walletActiveCount` 0. `userId` is the signed-in user's id or null; when it stops matching the client's user (demo reset, expired session) the client re-reads `/api/me` and the router signs the UI out.

### GET `/api/points/ledger` — user
Returns `LedgerResponse` `{ balance, pointsFromReportsToday, dailyCap, entries }`, newest first, at most 50. Guests get an empty ledger with balance 0.
Ledger reasons and the label each writer must store (`addLedger` in `db.ts`):

| reason | delta | label | ref | written by |
|---|---|---|---|---|
| `welcome` | +110 | `Welcome bonus` | null | auth (done) |
| `report` | +10 | `Report · <area name>` | area id | reports |
| `redeem` | −cost | `Redeemed · <reward title>` | wallet item id | rewards |
| `coupon_used` | +20 (`COUPON_USE_BONUS`) | `Coupon used · <offer title>` | wallet item id | staff |

A report made after the daily cap writes no ledger row.

### GET `/api/starting-points` — user
Returns `StartingPointsResponse` `{ startingPoints, currentId }` (11 presets; groups `campus` and `mtr`). An MTR exit also carries `area` (`hku` \| `sai-ying-pun` \| `kennedy-town`), `areaName` ("HKU"), `exit` ("B1") and `exitNote` (what is at the exit); Beyond Campus "Set location" lists the exits of one `area` (`/beyond/location/:areaId`). Campus presets have none of these.

### PUT `/api/me/starting-point` — user
Body `SetStartingPointRequest` `{ startingPointId }`. Returns `UserResponse`. Bumps `version`.
Errors: `UNAUTHENTICATED`, `BAD_REQUEST` (unknown id).

---

## Campus (`routes/campus.ts`)

Use `allAreaSummaries(db, now)`, `areaSummary(db, id, now)` and `buildingSummary(building, areas)` from `src/worker/readings.ts`; they apply the crowd rules of DECISIONS §5 (`src/shared/crowd.ts`). All endpoints: access `user`; error `UNAUTHENTICATED`.

Fields the redesigned In Campus screens use:
- `crowd` on every area is an `AreaCrowd`: the reading (`level`, `source`, `reportCount`, `newestMinutesAgo`, `noise`) plus `percent`, the same weighted mean on a 10–90 scale: `round(((mean − 1) / 4) × 80 + 10)`, so level 1 = 10 %, 3 = 50 %, 5 = 90 %. A typical reading gives the percent of its typical level. The screens show the word of the percent's band and the number, e.g. "Busy 70%".
- `indoor` (on `BuildingSummary` and `AreaSummary`): true only for Chi Wah Learning Commons and its areas. The web app opens the indoor plan, area and route screens only when it is true, and the results list shows only such areas. The API itself still answers for every building and area.
- `outletsTotal` / `outletsFree` on an area: illustrative static counts seeded for Chi Wah areas that have power outlets; `null` everywhere else.

### GET `/api/campus/map`
Returns `CampusMapResponse` `{ map, buildings: BuildingSummary[] }`. `map` is `campus.json`'s `map`: `viewBox` plus the decorative `paths` copied from the Figma campus map (`ground` rect, `green`/`water` ellipses, `road` paths with `width` and `casing`). Each building's `mapRect` is its outline on that map: `points` (polygon), the bounding box `x/y/w/h`, and `pin` (where the "you are here" dot goes when the building is the user's starting point, or null). Building `level` = rounded mean of its areas' levels; `percent` = rounded mean of its areas' `crowd.percent`; `indoor` as above; `walk` = `WalkEstimate` from the user's saved starting point to the building (`{ metres, minutes, label }`).

### GET `/api/campus/areas`
Query (all optional): `buildingId`, `type` (`study` | `canteen` | `other`). Other filtering and sorting (quiet zone, outlets, group tables, walking time, crowd) is done on the client (`src/web/features/campus/filters.ts`).
Returns `AreasResponse` `{ areas: AreaSummary[], myReports }` in catalogue order. `myReports` is null for guests; for HKU members it is `{ pointsFromReportsToday, dailyCap, cooldowns }`, where `cooldowns` maps the id of every area the user reported in the last 30 minutes to the time they may report it again (no screen shows it at the moment).
Errors: `BAD_REQUEST` (unknown `type`).

### GET `/api/campus/buildings/:buildingId`
Returns `BuildingDetailResponse` `{ building: BuildingDetail }` with `floorPlans` (each floor's `planViewBox`, `planImage`, `planNote`, `areas` with `rect`, `points`, `badge` and reading, `fixtures`) and `walkSteps`. A floor with a `planImage` (Chi Wah 1/F: `/assets/campus/chi-wah-floor.jpg`) is drawn as that picture with each area's `points` polygon (image coordinates = `planViewBox`) on top; `rect` is then the polygon's bounding box. Other floors have `planImage: null`, `points: null` and are drawn as blocks from `rect`.
The `/campus/b/chi-wah` screen lays the `rect`s out as blocks on every floor; the Report "Pinpoint location" screen uses the picture and polygons.
Errors: `NOT_FOUND`.

### GET `/api/campus/areas/:areaId`
Returns `AreaDetailResponse`:
- `area: AreaDetail` — summary + `rect`, `typical` (15 levels for hours 8..22 HKT), `typicalStartHour` 8, `currentHour` (HKT, 0–23), `emptiesAfterHour` (the Hong Kong hour after which the typical day stays at Light or below, shown as "Usually empties after 6pm"; `null` when it never gets busier than that).
- `from`, `walk` — the user's saved starting point and the walk from it to the area's building.
- `quieterCount` — how many other `indoor` areas at most a 10-minute walk away currently have a lower `crowd.percent` ("See N quieter places").
- `myReport` — for HKU members `{ lastReportedAt, nextAllowedAt, pointsFromReportsToday, dailyCap }` (`nextAllowedAt` null when a report is allowed now; at `pointsFromReportsToday >= dailyCap` the next report earns 0 points); `null` for guests.
- `lessBusy` — up to 3 areas of the same `type` with a strictly lower level, least busy first (ties: same building first). Not shown by the current screens.

Errors: `NOT_FOUND`.

### GET `/api/campus/areas/:areaId/route`
Query: `from` (starting point id; default the user's saved one).
Returns `RouteResponse` `{ area, from, walk, steps, arrivesAt }`. `walk` = `walkEstimate(from, building)` from `src/shared/geo.ts`. `steps` = the building's `walkSteps` plus a last step `Go to <floor label> · <area name>`. `arrivesAt` = server time + `walk.minutes` (ISO), shown as "ARRIVES 9:43".
Errors: `NOT_FOUND` (area), `BAD_REQUEST` (unknown `from`).

---

## Reports (`routes/reports.ts`)

### POST `/api/reports` — hku
Body `SubmitReportRequest` `{ areaId, level (1–5), noise ('quiet'|'moderate'|'loud'), note? (<= 140 chars) }`.
Rules: one report per user per area per 30 min. Each accepted report earns +10 until the user has 50 points from reports today (HKT); after that the report still counts with `pointsEarned: 0`, `capReached: true`. Outliers are accepted. Insert with `source = 'user'`, write the ledger row, `bumpVersion`.
Returns `SubmitReportResponse` (= `ReportResult`) `{ report, pointsEarned, capReached, pointsFromReportsToday, dailyCap, balance, area }` where `area` carries the recomputed reading. `capReached` is true when the user's total for today has reached the cap after this report.
Errors: `UNAUTHENTICATED`, `HKU_ONLY`, `BAD_REQUEST`, `NOT_FOUND` (area), `REPORT_TOO_SOON` (message "You reported this area recently", `details.nextAllowedAt`). The form does not check the cooldown beforehand: on `REPORT_TOO_SOON` it shows the "Report not accepted" screen (`/report/:areaId?rejected=1`) with the time from `details.nextAllowedAt`.

### GET `/api/reports/latest?areaId=` — hku
Returns `LatestReportResponse` `{ result: ReportResult | null }`: the user's most recent report for the area, with the current balance and the area's current reading. Used by `/report/:areaId/done` so the result survives a reload. `pointsEarned` is what that report earned; `capReached`, `pointsFromReportsToday` and `balance` describe the user now, not at the time of the report. `report.id` is the row id as a string.
Errors: `UNAUTHENTICATED`, `HKU_ONLY`, `BAD_REQUEST` (missing `areaId`), `NOT_FOUND` (area).

---

## Rewards (`routes/rewards.ts`)

### GET `/api/rewards` — user
Returns `RewardsResponse` `{ balance, rewards: RewardView[] }` in catalogue order. Per reward: `shortBy` = max(0, cost − balance); `nextAvailableAt` set when the user redeemed it in the last 7 days; `canRedeem` = HKU member and `shortBy === 0` and `nextAvailableAt === null`. Guests: balance 0, `canRedeem` false. A reward can be both inside the 7-day limit and unaffordable: both fields are set, and the client shows the limit first (more points would not unlock it); the redeem endpoint also checks the limit first. Each reward also has `category` / `categoryLabel` (the chips on `/rewards`), `valueLabel` and `kindLabel` (the tile on the detail screen).

### GET `/api/rewards/:rewardId` — user
Returns `RewardDetailResponse` `{ balance, reward }`. Errors: `NOT_FOUND`.

### POST `/api/rewards/:rewardId/redeem` — hku
No body. In one transaction: check the 7-day limit and the balance, write a `redeem` ledger row (−cost), create a wallet item (`createWalletItem`, type `voucher`, title = reward title, subtitle = reward subtitle, `validUntil` = now + 30 days, `bonusPoints` 0), `bumpVersion`.
Returns `RedeemRewardResponse` `{ item, balance }`.
Errors: `UNAUTHENTICATED`, `HKU_ONLY`, `NOT_FOUND`, `INSUFFICIENT_POINTS` (`details.shortBy`), `REWARD_LIMIT` (`details.nextAvailableAt`). The "Confirm redemption" button is always enabled; the web app turns these two refusals into the "Unable to redeem" screen (`/rewards/:rewardId?failed=points` or `?failed=limit`).

---

## Wallet (`routes/wallet.ts`)

Rows map to `WalletItem` with `toWalletItem(row, now)` (`src/worker/walletItems.ts`); `status` is `expired` when an unused item is past `validUntil`.

### GET `/api/wallet` — hku
Returns `WalletResponse` `{ items }`, newest first. The client shows `active` under Active and `used` / `expired` under Used & expired.

### GET `/api/wallet/:itemId` — hku
Returns `WalletItemResponse` `{ item }`. Only the owner can read it; anyone else gets `NOT_FOUND`. The pass screen builds the QR from `${location.origin}/staff?code=${item.code}` and refetches on every live version change, so it flips to the "Coupon redeemed" / "Voucher redeemed" receipt when staff redeems. "Simulate staff scan" on the pass opens the same `/staff?code=` URL in a new tab.
Errors: `UNAUTHENTICATED`, `HKU_ONLY`, `NOT_FOUND`.

---

## Beyond Campus (`routes/beyond.ts`)

Walking distance: `walkEstimate(startingPoint, place)` from `src/shared/geo.ts`. Open status is computed from `hours` (index 0 = Monday, `[open, close]` as `"HHMM"`, HKT); a place with no opening hours at all is labelled "Closed". On/off query flags accept `1` or `true`.

### GET `/api/beyond/places` — user
Query `PlacesQuery`, all optional:

| Param | Values | Effect |
|---|---|---|
| `tab` | `all` (default) \| `food` \| `study` | filter by `kind` |
| `q` | text | case-insensitive match on name, category or tags |
| `maxWalk` | `5` \| `10` \| `15` | `walk.minutes <= maxWalk` |
| `type` | `restaurant` \| `cafe` \| `drinks` \| `library` | `placeType` equals it |
| `price` | `free` \| `le50` \| `51-100` \| `101-200` | the place's price band: `free` = `max` 0; `le50` = `max <= 50` (includes free); `51-100` and `101-200` = the band lies inside that range |
| `budget` | `50` \| `100` \| `200` | `priceBand.max <= budget` (older ceiling filter; the Filters page sends `price`) |
| `offer` | `1` | only places with an offer |
| `wifi` | `1` | only places with Wi-Fi |
| `power` | `1` | only places with power outlets (not on the Filters page) |
| `from` | starting point id | default: the user's saved starting point |

Returns `PlacesResponse` `{ places: PlaceSummary[], startingPoint }`: promoted places first in catalogue order (`promoted: true`, labelled "Promoted"), then the rest nearest first. The catalogue has four places (`foodstation`, `twenty-one-from-eight`, `tori-mama`, `po-kee`), all `kind: "food"`, so `tab=study` is empty. Each place also has `placeType` and `hoursText` (one line for the list card). `offer` on a place is `{ id, chipLabel }` or null. `startingPoint` carries the MTR-exit fields (`areaName`, `exit`) the location row shows as "HKU · Exit B1".
Errors: `UNAUTHENTICATED`, `BAD_REQUEST` (invalid value, unknown `from`).

### GET `/api/beyond/places/:placeId` — user
Query: `from` (optional). Returns `PlaceDetailResponse` `{ place: PlaceDetail, startingPoint }`; `place.offerDetail` is the `OfferView` of its offer or null. `place.photos: string[]` is the gallery (falls back to the single `photo`); `place.menuPhotos: string[]` feeds the menu preview page (empty when there is none). Display fields of the detail screen: `detailLayout` (`venue`: photos, hours table, location sketch; `place`: compact "Visit" section), `detailCategory`, `detailShowPrice`, `hoursRows` (`[{ label: "Monday–Saturday", value: "12–4:30 pm, 6–10 pm" }]`), `streetName` (on the sketch, or null), `shortAddress` (no district), `openriceUrl`, `openriceMenuUrl` ("Full menu on OpenRice", or null), `mapsUrl`, and `directionsUrl` (Google Maps walking directions from the request's starting point; the "Get directions" button).
Errors: `UNAUTHENTICATED`, `NOT_FOUND`, `BAD_REQUEST`.

### GET `/api/offers` — user
Returns `OffersResponse` `{ offers: OfferView[] }`.

### GET `/api/offers/:offerId` — user
Returns `OfferResponse` `{ offer: OfferView }`. `state` for the caller, in this order: `locked` (guest), `used`, `in_wallet`, `ended` (today HKT is after `validUntil`), else `available`. `walletItemId` is set for `in_wallet` and `used`. A coupon that was claimed but expired unused gives `ended` with `walletItemId: null`.
Errors: `UNAUTHENTICATED`, `NOT_FOUND`.

### POST `/api/offers/:offerId/claim` — hku
No body. One claim per user per offer, free. Creates a wallet item (`createWalletItem`, type `coupon`, title = offer title, subtitle = place name, `validUntil` = end of the offer's `validUntil` day in HKT, `bonusPoints` = offer `bonusPoints`, 20 for every seeded offer), `bumpVersion`.
Returns `ClaimOfferResponse` `{ item, offer }` (offer now `in_wallet`).
Errors: `UNAUTHENTICATED`, `HKU_ONLY`, `NOT_FOUND`, `ALREADY_CLAIMED` (`details.walletItemId`), `OFFER_ENDED`. `ALREADY_CLAIMED` is checked first, so it is also the answer for a claimed coupon whose offer has since ended.

---

## Staff (`routes/staff.ts`)

No session; every body carries the PIN (`DEMO_STAFF_PIN`). Codes are matched with `findWalletRowByCode` (case-insensitive, dashes optional).

### POST `/api/staff/pin` — pin
Body `StaffPinRequest` `{ pin }`. Returns `OkResponse`. Errors: `INVALID_PIN`.

### POST `/api/staff/lookup` — pin
Body `StaffCodeRequest` `{ pin, code }`. Returns `StaffLookupResponse` `{ item: StaffItem }` (any status; the page shows used / expired states itself). `holderName` is the owner's display name (or "Student"); `bonusPoints` is what the holder earns when it is redeemed (20 for coupons, 0 for vouchers).
Errors: `INVALID_PIN`, `BAD_REQUEST` (code missing or blank), `NOT_FOUND` ("No coupon or voucher with that code"; also for a code in the wrong format).

### POST `/api/staff/redeem` — pin
Body `StaffCodeRequest`. Idempotent:
- active -> mark used (`used_at = now`), award `bonus_points` to the holder when > 0 (ledger `coupon_used`), `bumpVersion`; returns `{ item, alreadyUsed: false }`.
- already used -> 200 `{ item, alreadyUsed: true }`; the page shows "Already used at <item.usedAt>". Nothing changes.

Errors: `INVALID_PIN`, `BAD_REQUEST`, `NOT_FOUND`, `ITEM_EXPIRED` (an unused item past `validUntil`; an item that was used before it expired still returns `alreadyUsed: true`).

---

## Demo tools (`routes/demo.ts`)

Public by design (course demo).

### GET `/api/demo/info`
Returns `DemoInfoResponse` `{ staffPin, seededAt, version, counts: { users, reports, walletItems }, areas }`. `areas` is every `AreaSummary` with its current reading, so the simulate form can list areas without a session. `seededAt` is the time of the last reset (or of the first start).

### GET `/api/demo/codes`
Returns `DemoCodesResponse` `{ codes: DemoCode[] }`: the 10 most recent sign-in codes (table `login_codes`), newest first, with `used`.

### POST `/api/demo/reset`
Body `DemoResetRequest` `{ keepAccounts? }` (default false). Calls `resetAll(db, now, keepAccounts)`: wipes reports, wallet, ledger and codes, re-seeds reports relative to now, bumps `version`. Without `keepAccounts` users and sessions are deleted too (every client notices within one live poll, because `/api/live` then returns `userId: null`; a browser that has signed out before returns to Welcome, any other one gets a new demo account from `POST /api/auth/demo` with its next refused request or reload); with it, HKU accounts get a fresh 110-point welcome entry.
Returns `DemoResetResponse` `{ ok: true, seededAt }`.

### POST `/api/demo/simulate`
Body `DemoSimulateRequest` `{ areaId?, count? (1–20, default 5), level? }`. Inserts reports with `user_id NULL`, `source = 'sim'`, created now: on `areaId` when given, otherwise spread over random areas; level = `level` when given, otherwise the area's typical level for this hour ±1. Noise follows the level (1–2 quiet, 3 moderate, 4–5 loud). `bumpVersion`.
Returns `DemoSimulateResponse` `{ created, areas }` (the touched areas with new readings).
Errors: `BAD_REQUEST`, `NOT_FOUND` (area).

---

## Pair devices (`routes/pair.ts`)

Two browsers type the same 6-digit number and then mirror each other (the presenter's phone drives, the big screen follows). The server keeps the room, shares the session between the two devices and relays their events; the meaning of an event is the client's business (`src/web/pair/`, see "Pairing" in `README.md`).

- A **device** is a random `deviceId` (8–64 characters of `A-Za-z0-9-`) kept in the browser's localStorage. A device is in at most one room; joining a new number ends the room it was in.
- A **room** is `waiting` (one device, for `PAIR_WAIT_SECONDS` = 2 minutes) or `paired` (exactly two devices). A paired room ends when either device leaves, or after `PAIR_IDLE_HOURS` = 6 hours without mirrored actions (heartbeats do not count). Rooms are not touched by `/api/demo/reset`.
- **pair member** access: the request carries `{ pairId, deviceId }` of a device in that room. Anything else (unknown, ended or expired room, device not in it) is `410 PAIR_GONE`. No session is needed; `pairId` is a random UUID known only to the two devices.
- **Session sharing**: on every pair call the server notes which user the calling device is signed in as. When the second device joins and the first one is signed in, the joiner gets a session cookie for the first device's user (also when the joiner was signed in as somebody else). In every other case a device calls `POST /api/pair/adopt` to be signed in as the other device's user: the first device right after the second one joined, and the following device after a mirrored sign-in. Sign-out is never mirrored by the server: each device calls `/api/auth/signout` itself.
- Tables `pair_rooms`, `pair_devices`, `pair_events` (`src/worker/db.ts`). Events older than 30 seconds are pruned on every send.

### POST `/api/pair/join` — public
Body `PairJoinRequest` `{ code, deviceId }` (`code`: 6 digits).
- No live room has the number -> opens a room; returns `{ pairId, status: "waiting", expiresAt, user, cursor }`.
- A waiting room has it -> joins; returns `{ status: "paired", expiresAt: null, user, … }` and may set the session cookie (session sharing). `user` is the caller's user afterwards.
- The caller is already in that room -> the room as it is (idempotent).

Errors: `BAD_REQUEST`, `PAIR_CODE_IN_USE` (the number belongs to a paired room of two other devices).

### GET `/api/pair/events?pairId=&deviceId=&after=` — pair member
Polled every `PAIR_POLL_MS` (250 ms) while paired (slower once neither device has been used for 2 minutes) and every 500 ms while waiting. Returns `PairEventsResponse` `{ status, events, cursor, peerUserId, peerSeenMsAgo }`: the **other** device's events with `seq > after`, oldest first (at most 200), and the cursor for the next poll. `after=-1` means "from now": no events, `cursor` = the newest sequence number. `peerUserId` / `peerSeenMsAgo` describe the other device (null while waiting).
Errors: `PAIR_GONE`, `BAD_REQUEST`.

### POST `/api/pair/events` — pair member
Body `PairSendRequest` `{ pairId, deviceId, events: PairEvent[] }` (1–100 events, each at most 32 000 characters of JSON). Appends them for the other device. Any event other than a heartbeat (`t: "hb"`) counts as activity for the 6-hour limit.
Returns `OkResponse`. Errors: `PAIR_GONE`, `BAD_REQUEST` (also while the room is still waiting).

`PairEvent` (`src/shared/types.ts`): `nav` (route change: push / replace / pop), `scroll` (position as a 0–1 ratio), `click`, `input`, `key` (each with a `PairTarget` describing the element), `write` (the outcome of a mutating API call: `{ method, path, body, status, json }`) and `hb` (heartbeat with the sender's route).

### POST `/api/pair/adopt` — pair member
Body `PairMember` `{ pairId, deviceId }`. If the other device is signed in as a different user than the caller (or the caller is signed out), starts a session for that user on the caller and sets the cookie. Returns `PairAdoptResponse` `{ user }` — the caller's user afterwards. Never signs anyone out.
Errors: `PAIR_GONE`.

### POST `/api/pair/leave` — public
Body `PairMember`. Ends the room for both devices (cancel waiting, or unpair); the other device learns it from its next poll (`PAIR_GONE`). Idempotent: always `OkResponse`.
