# UniGo — build decisions

UniGo is a phone-sized web app for HKU students: see how busy campus study/eating areas are, report conditions, earn points, redeem rewards, and find off-campus places with student offers. It is a course project that will be demoed live.

**What is the source of truth.** The team's Figma prototype is the source of truth for every screen it contains: layout, wording, colours, type sizes, navigation between those screens and what each one shows. The website was rebuilt screen by screen to match it (Welcome, sign-in, verify, setup, Home, Profile, In Campus, Report & Earn, Rewards, Beyond Campus, Offer, Wallet). This file governs only:

1. the **rules** behind the screens (stack, roles, the crowd calculation, points, limits, wallet and staff redemption, walking estimates), and
2. the **added screens** the prototype does not have: `/staff`, `/demo`, `/about`, `/pair`, the guest locked state, and the loading / empty / error states.

Where an older sentence in this file describes how a prototype screen looks and the prototype differs, the prototype wins. The route table and page files are in `docs/ROUTES.md`.

## 1. Stack and deployment

- One npm package at the repo root, TypeScript everywhere, Node 20+.
- Frontend: Vite + React 18 + React Router (SPA), plain CSS with design tokens (`src/web/tokens.css`), no UI framework. `qrcode` for QR rendering.
- Backend: one Cloudflare Worker using Hono. All data lives in ONE SQLite-backed Durable Object (`UniGoDO`, `ctx.storage.sql`). The Worker forwards every `/api/*` request to that single DO instance (`idFromName("main")`). No D1, no KV, no secrets, no account IDs in the repo.
- Static assets: Vite builds to `dist/`; Worker serves them via the `assets` binding with `not_found_handling: "single-page-application"` and `run_worker_first` for `/api/*`.
- `wrangler.jsonc`: name `unigo`, DO binding + `migrations` with `new_sqlite_classes`, route `{ "pattern": "unigo.easytrans.io", "custom_domain": true }`. Check the current Cloudflare docs for exact field names before writing config.
- Deployed by Cloudflare Workers Builds from GitHub (`npm run build` then `npx wrangler deploy`). The repo must deploy with no manual resource creation.
- Local: `npm run dev` runs the Worker (wrangler dev) and Vite together; `npm run build`; `npm run typecheck`; `npm run test:e2e` (Playwright).
- Realtime: clients poll `GET /api/live` (returns a monotonically increasing `version` plus the user's balance) every 2.5 s and refetch the data they show when it changes. No WebSockets.

## 2. Repository layout

```
docs/            DECISIONS.md, API.md, ROUTES.md, DEMO-SCRIPT.md
seed/            *.json seed data (imported by the worker at build time)
public/assets/   logo, photos exported from Figma
src/shared/      types.ts, constants.ts, crowd.ts (pure functions shared by web + worker)
src/worker/      index.ts (Hono app + DO forwarder), do.ts, db.ts (schema + seed loader),
                 routes/{auth,campus,reports,rewards,wallet,beyond,staff,demo,pair}.ts
src/web/         main.tsx, App.tsx (router), api.ts, tokens.css, ui/ (shared components), pair/ (device mirroring),
                 features/{auth,home,profile,about,campus,report,rewards,wallet,beyond,staff,demo,pair}/
tests/e2e/       Playwright specs
```

## 3. Navigation and routes

Navigation follows the prototype: a Home hub with back arrows on every feature root, plus the prototype's bottom tab bar (Map / Report / Rewards / Me) on the campus map and the indoor plan only. Home has no footer links and shows no points number; Welcome has only "Get started". The pages without a prototype frame are reached from Profile, under "Sign out": **Pair devices**, **Demo tools**, **About UniGo**. Result screens (report submitted, reward redeemed) replace history so Back cannot re-submit.

Entry: a visitor does not sign in. The app calls `POST /api/auth/demo`, which creates a fresh HKU account named "Student" with the welcome points, and opens Home. The email + code screens are shown only in a browser that has used **Sign out** (it sets localStorage `unigo.manualSignIn`), so the sign-in flow can still be demoed.

| Route | Screen |
|---|---|
| `/` | Welcome (only after Sign out; otherwise the visitor is on `/home`) |
| `/signin` | Email sign-in (HKU email, or "Use another email") |
| `/verify` | 6-digit code |
| `/setup` | Display name and optional birthday (first sign-in only) |
| `/home` | Hub: Campus Explorer, Report & Earn, Beyond Campus, Rewards, Wallet, Profile |
| `/profile` | Name, role, verified email, birthday, Sign out; links to Pair devices, Demo tools, About |
| `/campus` | Campus map: buildings are buttons (tap = select, details in the bottom card), search, chips, Filters sheet (`?sheet=filters`), results list (`?view=list`), tab bar |
| `/campus/b/:buildingId` | Indoor plan with floor chips; Chi Wah Learning Commons only |
| `/campus/area/:areaId` | Area detail: crowd word + percent, level N / 5, noise, power outlets, last updated, typical day, "See N quieter places" |
| `/campus/area/:areaId/route` | Walk time and distance, arrival time, numbered steps, "Start walking" -> "I've arrived — report how busy it is" -> report form |
| `/report` | "Report Conditions": the campus picture; only Chi Wah can be opened |
| `/report/b/:buildingId` | "Pinpoint location": tap an area on the floor plan, or steer the pointer with the trackpad; then "Report <area>" |
| `/report/:areaId` | Report form (crowd 1–5, noise, optional facility issue); "Report not accepted" when the server refuses |
| `/report/:areaId/done` | "Report submitted": points earned, balance, rewards within reach |
| `/rewards` | Balance card, category chips, reward list |
| `/rewards/:rewardId` | Reward details + "Confirm redemption"; then "Reward redeemed" or "Unable to redeem" |
| `/wallet` | "My Wallet": points, Active / Used & expired (coupons and vouchers together) |
| `/wallet/:itemId` | Pass: QR + code; flips live to the "redeemed" receipt when staff redeems |
| `/beyond` | Explore: location, search, tabs, filters, place cards |
| `/beyond/location`, `/beyond/location/:areaId` | Set location: area, then station exit |
| `/beyond/filters` | Filters page |
| `/beyond/search` | Search page |
| `/beyond/places/:placeId` | Place: venue layout or compact place layout, from data |
| `/beyond/places/:placeId/menu` | Menu preview: menu photo(s) + link to the full menu on OpenRice |
| `/offers/:offerId` | Offer details: available / claimed / used / ended / locked (guest) |
| `/staff` | Merchant page: PIN, then enter or scan a code to redeem |
| `/demo` | Demo tools: reset, simulate other students' reports, staff PIN, last sign-in codes |
| `/about` | How UniGo works, demo-data notice, short terms and privacy |
| `/pair` | Pair devices: type the same 6-digit number on two devices; they then mirror each other (phone drives, big screen follows) |

Desktop: the app renders inside a centred phone frame (max-width 430px). On phones it is full-bleed. Never draw a fake status bar, keyboard or home indicator.

## 4. Roles and auth

- Default entry is automatic (see §3): `POST /api/auth/demo` makes a new HKU account per visitor, so the class can use the app at once. Demo-grade: anyone gets an HKU account without proving anything.
- Sign-in (after Sign out) = email + 6-digit code. No real email is sent: the API returns the code in demo mode and the Verify screen shows it in an in-app banner labelled "Simulated email". Wrong code -> inline error; codes expire after 10 minutes; resend works.
- Role is derived on the server from the email domain: `@connect.hku.hk` or `@hku.hk` -> `hku`; anything else -> `guest`.
- Guest: can browse campus map, areas, Beyond Campus. Cannot report, earn, redeem, claim offers or open Wallet; those show one shared locked state: "Verify your HKU email to unlock" with a button that signs out and opens the HKU sign-in.
- Session: httpOnly cookie, 30 days. The server stores the display name only. The optional birthday (day and month) from the prototype's setup screen is kept in the browser's localStorage and shown on Profile; "Add photo" is drawn but does nothing. Profile has no name editing and no activity list.

## 5. Campus model and crowd metric

- Hierarchy: Building -> Floor -> Area. One hierarchy used by both exploring and reporting. Area has: id, name, type (study | canteen | other), static attributes (quiet zone, power outlets, group tables), rectangle on the floor plan.
- Campus map = the prototype's "In Campus / 01 Campus map" drawing (background, green areas, roads and the 12 building blocks as polygons, all in `seed/campus.json`). A building is a button: tapping it selects it and the bottom card shows its crowd; it does not navigate.
- **Indoor only for Chi Wah Learning Commons**, as in the prototype: it is the only building with an indoor plan, area pages and routes (`indoor: true` in the API), and the only one that can be reported from the Report screens. The other eleven buildings show their crowd on the map and "Indoor map not available yet"; their building / area URLs redirect to the map. Their areas still exist in the data (they feed the building's crowd and can be simulated on `/demo`).
- Indoor plan (`/campus/b/chi-wah`): every floor is drawn as blocks. The Report "Pinpoint location" screen uses the prototype's isometric picture for 1/F (`public/assets/campus/chi-wah-floor.jpg`, one polygon per reportable area; the lettered zones A–H are corridors and are not reportable) and blocks for the other floors.
- Crowd scale: 1 Empty, 2 Light, 3 Moderate, 4 Busy, 5 Full. **Display follows the prototype: word + percentage + colour** ("Busy 70%"), and "N / 5" on the area page. The percentage is the same weighted mean as the level on a 10–90 scale: `round(((mean − 1) / 4) × 80 + 10)` (level 1 = 10 %, 3 = 50 %, 5 = 90 %); the word is the band of the percentage. The report form and the Report screens use the prototype's occupancy wording (1 Almost empty, 2 Lightly occupied, 3 Moderately busy, 4 Busy, 5 Very busy).
- "N outlets free" / "N free of M" are illustrative static numbers seeded for Chi Wah areas; nobody reports them.
- Area live level = weighted mean of reports from the last 30 minutes, weight = 0.5^(ageMinutes/15); a report that differs from the median of the other recent reports by >= 2 (when there are >= 3 others) gets weight x0.3. Round to the nearest integer for display.
- No report in the last 30 min -> show the seeded typical level for the current hour; the area page then says "No recent reports" under Last updated.
- With reports: "Last updated X min ago · N reports"; the map shows "N student reports · updated X min ago". Noise = most common noise among recent reports (Quiet / Moderate / Loud).
- Building level = rounded mean of its areas' levels; building percentage = rounded mean of its areas' percentages.
- Typical day = seeded hourly levels 8:00-22:00 per area; the area page draws eight bars (9am–9pm) with the current hour highlighted and the heading "Usually empties after <hour>".
- Results list ("N places match"): Chi Wah areas that pass the filters (type, quiet / power outlet / group table, max walking time 3–10 min from the starting point), sorted by walk, quietest or outlets.
- Use Hong Kong time (UTC+8) for hours.

## 6. Reports and points

- HKU members only. One report per user per area per 30 minutes. The form is always shown; when the server refuses a second report, the prototype's **"Report not accepted"** screen gives the reason and the time the area can be reported again, with "Revise report" and "Done".
- Every accepted report: +10 points, until the daily cap of 50 points from reports (after that the report still counts, 0 points, cap explained).
- Outliers are accepted (down-weighted as above); never rejected for disagreeing.
- After submit: "Report submitted" shows points earned, the new balance and how many rewards can be redeemed now; "Redeem rewards" and "Back to home".
- Points are a ledger (`points_ledger`: user, delta, reason, ref, created_at). Balance = SUM. Every new HKU account gets a 110-point welcome entry so the demo can show redemption.

## 7. Rewards, offers, wallet, staff

- Rewards cost points: Café voucher HK$20 (100), Printing credit HK$10 (60), 15% off bubble tea (50), Bookstore voucher HK$50 (300). Limit: each reward once per user per 7 days. As in the prototype, "Confirm redemption · N pts" is always enabled; when the server refuses (too few points, or the weekly limit) the **"Unable to redeem"** screen shows why (required / balance / still needed, or when it is available again). Success shows "Reward redeemed" with the voucher code.
- Offers (Beyond Campus) are free to claim, HKU members only, one per user per offer. Using a coupon gives +20 points (`COUPON_USE_BONUS`), shown on the receipt and in the Wallet after staff redeem it.
- Redeemed rewards and claimed offers both become `wallet_items` (type voucher | coupon) with code `UNIGO-XXXX-XXXX`, status active | used | expired, valid_until (30 days for vouchers; offer end date for coupons).
- Pass screen shows a real QR that encodes `https://<origin>/staff?code=<code>` plus the code as text. It polls and flips to the "Coupon redeemed" / "Voucher redeemed" receipt when redeemed. "Simulate staff scan" under the pass opens the staff page for that code in a new tab (the PIN is still needed).
- `/staff`: enter PIN (demo PIN `2580`, shown on `/demo`), then type or arrive with `?code=`; shows the item, "Confirm redemption"; redeem is idempotent (second attempt -> "Already used at <time>").

## 8. Beyond Campus

- **The catalogue is the prototype's four places**: #24 Foodstation, Twenty One from Eight, Tori Mama (each with one HKU offer) and Po Kee (no offer). `seed/places.json`, `seed/offers.json`.
- Two detail layouts chosen by data (`detailLayout`): "venue" (photo carousel, opening-hours rows, offer, menu preview, OpenRice, location sketch) and the compact "place" (one photo, Visit section, offer).
- Places have coordinates; walking distance/time is computed: metres = haversine x 1.3, minutes = ceil(metres / 75). One formatter: "~4 min · 300 m" (km with one decimal above 1000 m).
- One "Starting point" setting (stored per user, default HKU MTR Exit B1). Beyond Campus changes it on the "Set location" pages: area (HKU / Sai Ying Pun / Kennedy Town) -> station exit. "Use current location" is drawn but disabled: no GPS.
- List order as in the prototype: promoted places first (labelled "Promoted"), then nearest first. Places with an offer show the offer chip.
- Tabs: All / Food & drink / Study spots (no study spot is in the catalogue, so that tab shows the empty state). Filters page: place type, budget per person, walking time (5 / 10 / 15 min), has an HKU offer, Wi-Fi. Search page: suggestions, then live results matching name, cuisine or category; empty state.
- Open/closed status computed from structured hours.
- Links out (new tab) where a URL exists: "Get directions" (Google Maps walking directions from the starting point), "View on OpenRice", "Full menu on OpenRice", the location sketch.

## 9. Design tokens

- Font: Inter (system fallback). Brand teal `#007C70`, pressed `#00695F`, tint `#E3F0EC`. Ink `#14221E`, secondary text `#5E6B66`, hairline `#DDE4DF`, surface `#F2F5F2`, page `#FFFFFF`, welcome background `#DCE9E2`. Danger `#C0392B`, warning tint `#FDF3D7`.
- Crowd colours (fill / text-on-fill dark ink): 1 `#BFE3D0`, 2 `#8FD0AE`, 3 `#F2D675`, 4 `#F0A860`, 5 `#E2705C`.
- Gutter 24px, radius 12 (cards 16), primary button height 52, minimum text 12px, minimum tap target 44px.
- These tokens (`src/web/tokens.css`, `src/web/ui/`) apply to the added screens (`/staff`, `/demo`, `/about`, `/pair`) and the shared states. Every prototype screen takes its sizes, colours and type from its Figma frame instead (each feature's own CSS), including the prototype's own crowd colours on the In Campus and Report screens.

## 10. States and honesty

- Every data screen has loading (skeleton), empty and error-with-retry states, using shared components.
- Demo-data notice on About (Profile -> About UniGo): "Demo data — offers and rewards are illustrative, not real partnerships." Home follows the prototype and has no footer.
- `/demo` (Profile -> Demo tools) can reset all data to the seed. A full reset removes every account; a browser in automatic mode simply gets a new one. Seeded reports are created relative to "now" so the map looks alive right after a reset.
