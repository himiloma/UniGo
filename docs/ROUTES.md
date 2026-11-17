# Routes -> page files -> owners

`src/web/App.tsx` wires every route to a lazily loaded page (default export). Each feature keeps its pages, CSS and helpers inside its own folder under `src/web/features/`; anything used by more than one feature lives in `src/web/ui/` or `src/shared/`.

Every screen that has a frame in the team's Figma prototype is built to that frame (see the top of `docs/DECISIONS.md`); those pages draw their own header and buttons instead of the shared `<Page>` / `<Button>`. The screens the prototype does not have (`/staff`, `/demo`, `/about`, `/pair`, the guest locked state, loading / error states) use the UI kit in `src/web/ui/`.

**Entry.** `src/web/session.tsx` signs a visitor in automatically: when `/api/me` says nobody is signed in it calls `POST /api/auth/demo`, which creates a fresh HKU account named "Student", and the router lands on `/home`. The exception is a browser whose localStorage has `unigo.manualSignIn = "1"`; **Sign out** sets it, and from then on that browser shows Welcome and the email + code sign-in. A request refused with 401 (for example after a demo reset) starts a new demo account in the same way, unless the flag is set.

Guards applied by the router (pages do not re-check them):
- **signed-out only**: a signed-in user is redirected to `/home` (or `/setup` without a display name). With automatic entry these screens are only seen after Sign out.
- **user**: signed out -> `/`; no display name yet -> `/setup`.
- **hku**: as *user*, and guests see `<Page title back="/home"><LockedState/></Page>` instead of the page.
- **public**: no check.

| Route | Page file (under `src/web/features/`) | Guard | What it is | Worker module |
|---|---|---|---|---|
| `/` | `auth/WelcomePage.tsx` | signed-out only | Logo, headline, "Get started" (no other links) | `routes/auth.ts` |
| `/signin` | `auth/SignInPage.tsx` | signed-out only | HKU email, or "Use another email" | `routes/auth.ts` |
| `/verify` | `auth/VerifyPage.tsx` | signed-out only | 6-digit code; the "Simulated email" banner fills it in | `routes/auth.ts` |
| `/setup` | `auth/SetupPage.tsx` | user without name | Display name, optional birthday (`auth/birthday.ts`, kept in this browser only) | `routes/auth.ts` |
| `/home` | `home/HomePage.tsx` | user | Hub: Campus Explorer, Report & Earn, Beyond Campus, Rewards, Wallet, Profile | — |
| `/profile` | `profile/ProfilePage.tsx` | user | Name, role, email, birthday, Sign out; under it the links **Pair devices**, **Demo tools**, **About UniGo** | `routes/auth.ts` |
| `/about` | `about/AboutPage.tsx` | public | How UniGo works, demo-data notice | — |
| `/campus` | `campus/CampusMapPage.tsx` | user | Campus map: building buttons (select -> bottom card, `?b=`), search (`?q=`), chips (`?type=`, `?quiet=1`), tab bar | `routes/campus.ts` |
| `/campus?sheet=filters` | `campus/FiltersSheet.tsx` (inside the map page) | user | Filters bottom sheet: type, must-haves (`quiet`, `power`, `group`), max walk (`walk`); state in `campus/filters.ts` | `routes/campus.ts` |
| `/campus?view=list` | `campus/ResultsView.tsx` (inside the map page) | user | Matching places (`?sort=walk\|quiet\|outlets`, `?quieter=<areaId>`); a card opens the route | `routes/campus.ts` |
| `/campus/b/:buildingId` | `campus/BuildingPage.tsx` | user | Indoor plan with floor chips (`?floor=`, `?area=`). **Chi Wah only**: any other building redirects to `/campus` | `routes/campus.ts` |
| `/campus/area/:areaId` | `campus/AreaPage.tsx` | user | Area detail: crowd word + percent, facts, typical day, "See N quieter places". Areas outside Chi Wah redirect to `/campus` | `routes/campus.ts` |
| `/campus/area/:areaId/route` | `campus/RoutePage.tsx` | user | Walk time, arrival time, steps; "Start walking" (`?walking=1`) -> "I've arrived — report how busy it is" -> `/report/:areaId` | `routes/campus.ts` |
| `/report` | `report/ReportPickPage.tsx` | hku | "Report Conditions": the campus picture; only the Chi Wah pin / row / search result is a link | `routes/campus.ts` |
| `/report/b/:buildingId` | `report/ReportBuildingPage.tsx` | hku | "Pinpoint location": tap an area on the floor plan or steer the pointer with the trackpad (`?floor=`, `?area=`), then "Report <short name>" | `routes/campus.ts` |
| `/report/:areaId` | `report/ReportFormPage.tsx` | hku | Crowd 1–5, noise, optional facility issue; `?rejected=1` = "Report not accepted" (cooldown refusal) | `routes/reports.ts` |
| `/report/:areaId/done` | `report/ReportDonePage.tsx` | hku | "Report submitted": points earned, balance | `routes/reports.ts` |
| `/rewards` | `rewards/RewardsPage.tsx` | hku | Balance card, category chips, reward list | `routes/rewards.ts` |
| `/rewards/:rewardId` | `rewards/RewardDetailPage.tsx` | hku | Details + "Confirm redemption · N pts"; then "Reward redeemed" (history state) or "Unable to redeem" (`?failed=points\|limit`) | `routes/rewards.ts` |
| `/wallet` | `wallet/WalletPage.tsx` | hku | "My Wallet": points, Active, Used & expired | `routes/wallet.ts` |
| `/wallet/:itemId` | `wallet/WalletItemPage.tsx` | hku | Pass ("Show to staff", QR, "Simulate staff scan"); flips live to "Coupon / Voucher redeemed" | `routes/wallet.ts` |
| `/beyond` | `beyond/BeyondPage.tsx` | user | Explore: location, search link, tabs (`?tab=`), Filters link, place cards; list state in `beyond/params.ts` | `routes/beyond.ts` |
| `/beyond/location` | `beyond/LocationPage.tsx` | user | "Set location": choose an area | `routes/auth.ts` (starting points) |
| `/beyond/location/:areaId` | `beyond/StationPage.tsx` (re-exports `StationPage` of `LocationPage.tsx`) | user | "Choose a station exit": saves the starting point, back to `/beyond` | `routes/auth.ts` |
| `/beyond/filters` | `beyond/FiltersPage.tsx` | user | Place type, budget, walking time, offer, Wi-Fi (`?type=&price=&maxWalk=&offer=&wifi=`); "Show results · N" | `routes/beyond.ts` |
| `/beyond/search` | `beyond/SearchPage.tsx` | user | Suggestions, then live results (`?q=`) | `routes/beyond.ts` |
| `/beyond/places/:placeId` | `beyond/PlacePage.tsx` | user | Venue or compact place layout; "Get directions", "Preview menu", "View on OpenRice" | `routes/beyond.ts` |
| `/beyond/places/:placeId/menu` | `beyond/MenuPage.tsx` | user | Menu photo(s) + "Full menu on OpenRice" | `routes/beyond.ts` |
| `/offers/:offerId` | `beyond/OfferPage.tsx` | user (page shows the locked state for guests itself) | "Offer details": "Claim offer" -> saved sheet; later "View claimed offer" | `routes/beyond.ts` |
| `/staff` | `staff/StaffPage.tsx` | public | Merchant page: PIN, then a code to redeem | `routes/staff.ts` |
| `/demo` | `demo/DemoPage.tsx` | public | Reset, simulate reports, staff PIN, sign-in codes | `routes/demo.ts` |
| `/pair` | `pair/PairPage.tsx` | public | Pair devices (+ `src/web/pair/`) | `routes/pair.ts` |
| `/kit` (dev server only) | `../ui/KitPage.tsx` | public | UI kit gallery | — |

Any unknown path redirects to `/`.

Shared pieces inside features: `campus/kit.tsx` (crowd word / percent / colours, header, tab bar), `report/kit.tsx` (`VotePage`, `VoteButton`, `VoteChip`, `VoteResult`; also used by Rewards), `beyond/bits.tsx` (`Screen`, `TopBar`, `PlaceCard`), `auth/Logo.tsx`.

## Conventions for feature code

- **Page file**: default-export one component. A screen with a prototype frame follows the frame and uses its feature's own shell (`VotePage`, `Screen`, `campus/kit` `Header`); a screen without one wraps itself in `<Page title back=…>` from `src/web/ui`. Feature roots go back to `/home`; deeper screens point at their parent route.
- **Data**: `const q = useLiveQuery(() => api.x.y(id), [id])` from `src/web/live.tsx`; render `SkeletonList`/`Skeleton` while `q.loading`, `ErrorRetry` on `q.error`, `EmptyState` for empty lists. It refetches by itself when the live version changes. Never call `fetch` directly; use `api.*`. Deps must be strings/numbers/booleans.
- **Writes**: call `api.*`, show `errorMessage(err)` inline or with `useToast()`. After a write the live poll refreshes other screens within 2.5 s; call `useLive().refresh()` for an immediate balance update.
- **Result screens** (`/report/:areaId/done`, "Reward redeemed", "Unable to redeem", "Report not accepted"): navigate with `{ replace: true }` and use `VoteResult` from `report/kit.tsx`; their buttons use `to` + `replace`. A refusal screen is shown from a URL flag (`?rejected=1`, `?failed=…`) and only while the server still gives the reason, so it survives a reload and mirrors to a paired device.
- **Session**: `useSession()` gives `user` (`role`, `displayName`, `startingPointId`). Balance and wallet count: `useLive()`.
- **CSS**: one or more `.css` files inside the feature folder, imported by the page, every class prefixed with the feature name (`campusx-…`, `report-…`, `wallet-…`). Prototype screens take their sizes and colours from the Figma frame; the other screens use the variables in `tokens.css`.
- **Formatting**: `src/web/format.ts` (dates in Hong Kong time, points), `src/shared/crowd.ts` (`describeReports`), `src/shared/geo.ts` (`formatWalk`), `src/shared/constants.ts` (labels, rules, copy).
- **Worker**: fill in the handlers of your `src/worker/routes/<module>.ts`, keeping the exported name and paths. Use `c.var.db`, `c.var.now`, `c.var.user`, `requireUser(c)`, `requireHku(c)`, `readJson(c)`, `throw new ApiError(code, message, details?)` (`http.ts`); `bumpVersion(db)` after every write; helpers in `db.ts` (ledger, balance), `readings.ts` (crowd readings), `walletItems.ts` (create / map / find by code), `catalog.ts` (seed data). Respond with `c.json<ResponseType>(…)` using the types in `src/shared/types.ts`.
- **Pair devices**: while two devices are paired (`/pair`), `src/web/pair/engine.ts` mirrors route changes, scrolling, clicks, typing and writes between them, for every page, with no code in the pages. To stay mirrorable: use real `<a>` / `<button>` / form controls (give repeated controls distinct text, `aria-label` or `name`), keep filter state in the URL or in controls, and make every write through `api.*` (a paired follower does not send it; it receives the leader's result). Put `data-pair-ignore` on anything that must stay local to one device (the Pair screen, the Paired pill, the Report trackpad: the pointer is steered per device, the chosen area travels in the URL).
- **Tests**: Playwright specs are files in `tests/e2e/`; each test uses its own fresh account so specs do not depend on each other (`helpers.ts`: `signIn` through the API, or `manualSignIn(context)` to set `unigo.manualSignIn` and see Welcome and the sign-in screens instead of the automatic entry). `demo-script.spec.ts` is the class demo end to end. HTTP rules are tested by `tests/api/run.mjs`.
- When an endpoint changes, update `docs/API.md`, `src/shared/types.ts` and `tests/api/run.mjs` together.
