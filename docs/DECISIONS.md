# UniGo — build decisions (source of truth)

UniGo is a phone-sized web app for HKU students: see how busy campus study/eating areas are, report conditions, earn points, redeem rewards, and find off-campus places with student offers. It is a course project that will be demoed live. Every agent building this app follows this file. Where the Figma prototype disagrees with this file, this file wins. Since 17 Nov 2026 the Figma file "UniGo (Copy)" holds a "current" set of frames generated from the website, so the two match; the earlier hand-drawn frames are kept there as an archive.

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
docs/            DECISIONS.md, API.md, ROUTES.md
seed/            *.json seed data (imported by the worker at build time)
public/assets/   logo, photos exported from Figma
src/shared/      types.ts, constants.ts, crowd.ts (pure functions shared by web + worker)
src/worker/      index.ts (Hono app + DO forwarder), do.ts, db.ts (schema + seed loader),
                 routes/{auth,campus,reports,rewards,wallet,beyond,staff,demo,pair}.ts
src/web/         main.tsx, App.tsx (router), api.ts, tokens.css, ui/ (shared components), pair/ (device mirroring),
                 features/{auth,home,campus,report,rewards,wallet,beyond,staff,demo}/
tests/e2e/       Playwright specs
```

## 3. Navigation and routes

Home hub + back arrows. NO bottom tab bar. Every feature root has a back arrow to `/home`. Result screens (report submitted, reward redeemed, coupon used) replace history so Back cannot re-submit.

| Route | Screen |
|---|---|
| `/` | Welcome (redirects to `/home` when signed in) |
| `/signin` | Email sign-in (single screen; HKU or other email) |
| `/verify` | 6-digit code |
| `/setup` | Display name (first sign-in only) |
| `/home` | Hub: live points balance, wallet count, entries to Campus, Report, Beyond, Rewards, Wallet |
| `/profile` | Name, role, email, My activity (ledger), sign out, link to About |
| `/campus` | Campus map (SVG, buildings coloured by crowd level) + search + quick filter chips (shared by map and list) + list toggle |
| `/campus/b/:buildingId` | Building floor plan with floor tabs, zones coloured by level |
| `/campus/area/:areaId` | Area detail: level, noise, report count, freshness, typical-day chart; actions Report this area / Directions / See less busy places |
| `/campus/area/:areaId/route` | Mini campus map with the destination highlighted, then text walking steps from the starting point; "I've arrived" -> report form |
| `/report` | Pick where to report: campus map (default) or list; entry from Home "Report & Earn" |
| `/report/b/:buildingId` | Pick the area on the building's floor plan (tap to select, or the list under it; `?floor=…&area=…`), then "Report <area>" -> report form |
| `/report/:areaId` | Report form (crowd 1-5, noise, optional note) |
| `/report/:areaId/done` | Result (accepted, points earned, new level) |
| `/rewards` | Balance card + reward list |
| `/rewards/:rewardId` | Reward detail + confirm |
| `/wallet` | Active / Used & expired items (coupons and vouchers together) |
| `/wallet/:itemId` | Pass: QR + code; flips to "Used" live when staff redeems |
| `/beyond` | Off-campus places list: tabs, search, filters, starting point |
| `/beyond/places/:placeId` | One data-driven place template (photo gallery when the place has several photos) |
| `/beyond/places/:placeId/menu` | Menu preview: menu photo(s) + link to the full menu on OpenRice |
| `/offers/:offerId` | Offer detail: available / in wallet / used / locked (guest) |
| `/staff` | Merchant page: PIN, then enter or scan a code to redeem |
| `/demo` | Demo tools: reset, simulate other students' reports, staff PIN, last sign-in codes |
| `/about` | How UniGo works, demo-data notice, short terms and privacy |
| `/pair` | Pair devices: type the same 6-digit number on two devices; they then mirror each other (phone drives, big screen follows) |

Desktop: the app renders inside a centred phone frame (max-width 430px). On phones it is full-bleed. Never draw a fake status bar, keyboard or home indicator.

## 4. Roles and auth

- Sign-in = email + 6-digit code. No real email is sent: the API returns the code in demo mode and the Verify screen shows it in an in-app banner labelled "Simulated email". Wrong code -> inline error; codes expire after 10 minutes; resend works.
- Role is derived on the server from the email domain: `@connect.hku.hk` or `@hku.hk` -> `hku`; anything else -> `guest`.
- Guest: can browse campus map, areas, Beyond Campus. Cannot report, earn, redeem, claim offers or open Wallet; those show one shared locked state: "Verify your HKU email to unlock" with a link to sign in again.
- Session: httpOnly cookie, 30 days. Collect display name only (no birthday, no photo).

## 5. Campus model and crowd metric

- Hierarchy: Building -> Floor -> Area. One hierarchy used by both exploring and reporting. Area has: id, name, type (study | canteen | other), static attributes (quiet zone, power outlets, group tables), rectangle on the floor plan.
- Campus map = the Figma "In Campus / 01 Campus map" drawing (background, green areas, roads and the 12 building blocks as polygons, all in `seed/campus.json`), re-coloured with the crowd tokens. Inside the map only, block labels use the prototype's small type (10px).
- Chi Wah 1/F uses the prototype's isometric floor-plan picture (`public/assets/campus/chi-wah-floor.jpg`) with one polygon per reportable area; the lettered zones A–H are corridors and are not reportable. Every other floor is a simple block plan.
- Crowd scale (the only one): 1 Empty, 2 Light, 3 Moderate, 4 Busy, 5 Full. Always show number + word + colour. No percentages, no "outlets free" counts.
- Area live level = weighted mean of reports from the last 30 minutes, weight = 0.5^(ageMinutes/15); a report that differs from the median of the other recent reports by >= 2 (when there are >= 3 others) gets weight x0.3. Round to the nearest integer for display.
- No report in the last 30 min -> show the seeded typical level for the current hour, in a muted style, labelled "Typical for this time · no recent reports".
- Show "N reports · newest X min ago". Noise = most common noise among recent reports (Quiet / Moderate / Loud).
- Building level = rounded mean of its areas' levels.
- Typical-day chart = seeded hourly levels 8:00-22:00 per area, current hour highlighted.
- Use Hong Kong time (UTC+8) for hours.

## 6. Reports and points

- HKU members only. One report per user per area per 30 minutes (second attempt -> "You reported this area recently").
- Every accepted report: +10 points, until the daily cap of 50 points from reports (after that the report still counts, 0 points, cap explained).
- Outliers are accepted (down-weighted as above); never rejected for disagreeing.
- After submit: result screen shows points earned, new balance, and the area's new level; "Back to area" and "Redeem rewards".
- Points are a ledger (`points_ledger`: user, delta, reason, ref, created_at). Balance = SUM. Every new HKU account gets a 110-point welcome entry so the demo can show redemption.

## 7. Rewards, offers, wallet, staff

- Rewards cost points: Café voucher HK$20 (100), Printing credit HK$10 (60), 15% off bubble tea (50), Bookstore voucher HK$50 (300). Limit: each reward once per user per 7 days. Not enough points -> disabled button "Need N more pts" (no failure screen).
- Offers (Beyond Campus) are free to claim, HKU members only, one per user per offer. Using a coupon gives +5 points, stated on the offer page.
- Redeemed rewards and claimed offers both become `wallet_items` (type voucher | coupon) with code `UNIGO-XXXX-XXXX`, status active | used | expired, valid_until (30 days for vouchers; offer end date for coupons).
- Pass screen shows a real QR that encodes `https://<origin>/staff?code=<code>` plus the code as text. It polls and flips to "Used" when redeemed.
- `/staff`: enter PIN (demo PIN `2580`, shown on `/demo`), then type or arrive with `?code=`; shows the item, "Confirm redemption"; redeem is idempotent (second attempt -> "Already used at <time>").

## 8. Beyond Campus

- One place template. Places have coordinates; walking distance/time is computed: metres = haversine x 1.3, minutes = ceil(metres / 75). One formatter: "~4 min · 300 m" (km with one decimal above 1000 m).
- One "Starting point" setting (stored per user, default HKU MTR Exit B1) chosen from named presets with coordinates (campus buildings + MTR exits). No GPS.
- List sorted nearest first for real. Places with an offer show a "Student offer" chip; no "Promoted" pinning.
- Tabs: All / Food & drink / Study spots. Filters: max walk (5/10/15 min), budget ceiling, has offer, Wi-Fi, power outlets. Search matches name, cuisine, category; live results; empty state.
- Open/closed status computed from structured hours.
- Links out: "Menu on OpenRice" and "Open in Maps" (new tab) where a URL exists.

## 9. Design tokens

- Font: Inter (system fallback). Brand teal `#007C70`, pressed `#00695F`, tint `#E3F0EC`. Ink `#14221E`, secondary text `#5E6B66`, hairline `#DDE4DF`, surface `#F2F5F2`, page `#FFFFFF`, welcome background `#DCE9E2`. Danger `#C0392B`, warning tint `#FDF3D7`.
- Crowd colours (fill / text-on-fill dark ink): 1 `#BFE3D0`, 2 `#8FD0AE`, 3 `#F2D675`, 4 `#F0A860`, 5 `#E2705C`.
- Gutter 24px, radius 12 (cards 16), primary button height 52, minimum text 12px, minimum tap target 44px.
- Reference visuals: Home, sign-in and Beyond Campus frames in Figma are the style to match. In Campus and Vote & Rewards frames are layout references only and must be re-skinned to these tokens.

## 10. States and honesty

- Every data screen has loading (skeleton), empty and error-with-retry states, using shared components.
- Footer note on Home/About: "Demo data — offers and rewards are illustrative, not real partnerships."
- `/demo` can reset all data to the seed. Seeded reports are created relative to "now" so the map looks alive right after a reset.
