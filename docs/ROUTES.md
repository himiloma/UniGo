# Routes -> page files -> owners

`src/web/App.tsx` wires every route to a lazily loaded page (default export). Each feature keeps its pages, CSS and helpers inside its own folder under `src/web/features/`; anything used by more than one feature lives in `src/web/ui/` (for example `StartingPointSheet` and `SearchField`) or `src/shared/`.

Guards applied by the router (pages do not re-check them):
- **signed-out only**: a signed-in user is redirected to `/home` (or `/setup` without a display name).
- **user**: signed out -> `/`; no display name yet -> `/setup`.
- **hku**: as *user*, and guests see `<Page title back="/home"><LockedState/></Page>` instead of the page.
- **public**: no check.

| Route | Page file (under `src/web/features/`) | Guard | Owner folder | Worker module | Status |
|---|---|---|---|---|---|
| `/` | `auth/WelcomePage.tsx` | signed-out only | `auth` | `routes/auth.ts` | done |
| `/signin` | `auth/SignInPage.tsx` | signed-out only | `auth` | `routes/auth.ts` | done |
| `/verify` | `auth/VerifyPage.tsx` | signed-out only | `auth` | `routes/auth.ts` | done |
| `/setup` | `auth/SetupPage.tsx` | user without name | `auth` | `routes/auth.ts` | done |
| `/home` | `home/HomePage.tsx` | user | `home` | `routes/auth.ts` (`/live`) | done |
| `/profile` | `profile/ProfilePage.tsx` | user | `profile` | `routes/auth.ts` | done |
| `/about` | `about/AboutPage.tsx` | public | `about` | — | done |
| `/campus` | `campus/CampusMapPage.tsx` | user | `campus` | `routes/campus.ts` | done |
| `/campus/b/:buildingId` | `campus/BuildingPage.tsx` | user | `campus` | `routes/campus.ts` | done |
| `/campus/area/:areaId` | `campus/AreaPage.tsx` | user | `campus` | `routes/campus.ts` | done |
| `/campus/area/:areaId/route` | `campus/RoutePage.tsx` | user | `campus` | `routes/campus.ts` | done |
| `/report` | `report/ReportPickPage.tsx` | hku | `report` | `routes/reports.ts` | done |
| `/report/b/:buildingId` | `report/ReportBuildingPage.tsx` | hku | `report` (plan drawn by `campus/FloorPlan.tsx`) | `routes/campus.ts` | done |
| `/report/:areaId` | `report/ReportFormPage.tsx` | hku | `report` | `routes/reports.ts` | done |
| `/report/:areaId/done` | `report/ReportDonePage.tsx` | hku | `report` | `routes/reports.ts` | done |
| `/rewards` | `rewards/RewardsPage.tsx` | hku | `rewards` | `routes/rewards.ts` | done |
| `/rewards/:rewardId` | `rewards/RewardDetailPage.tsx` | hku | `rewards` | `routes/rewards.ts` | done |
| `/wallet` | `wallet/WalletPage.tsx` | hku | `wallet` | `routes/wallet.ts` | done |
| `/wallet/:itemId` | `wallet/WalletItemPage.tsx` | hku | `wallet` | `routes/wallet.ts` | done |
| `/beyond` | `beyond/BeyondPage.tsx` | user | `beyond` | `routes/beyond.ts` | done |
| `/beyond/places/:placeId` | `beyond/PlacePage.tsx` | user | `beyond` | `routes/beyond.ts` | done |
| `/beyond/places/:placeId/menu` | `beyond/MenuPage.tsx` | user | `beyond` | `routes/beyond.ts` | done |
| `/offers/:offerId` | `beyond/OfferPage.tsx` | user (page shows the locked state for guests itself) | `beyond` | `routes/beyond.ts` | done |
| `/staff` | `staff/StaffPage.tsx` | public | `staff` | `routes/staff.ts` | done |
| `/demo` | `demo/DemoPage.tsx` | public | `demo` | `routes/demo.ts` | done |
| `/pair` | `pair/PairPage.tsx` | public | `pair` (+ `src/web/pair/`) | `routes/pair.ts` | done |
| `/kit` (dev server only) | `../ui/KitPage.tsx` | public | shared | — | done |

Any unknown path redirects to `/`.

## Conventions for feature code

- **Page file**: default-export one component; wrap the screen in `<Page title back=…>` from `src/web/ui`. Feature roots use `back="/home"`; deeper screens point at their parent route.
- **Data**: `const q = useLiveQuery(() => api.x.y(id), [id])` from `src/web/live.tsx`; render `SkeletonList`/`Skeleton` while `q.loading`, `ErrorRetry` on `q.error`, `EmptyState` for empty lists. It refetches by itself when the live version changes. Never call `fetch` directly; use `api.*`. Deps must be strings/numbers/booleans.
- **Writes**: call `api.*`, show `errorMessage(err)` inline or with `useToast()`. After a write the live poll refreshes other screens within 2.5 s; call `useLive().refresh()` for an immediate balance update.
- **Result screens** (`/report/:areaId/done`, redeemed, used): navigate with `{ replace: true }` and use `ResultScreen`; its buttons use `to` + `replace`.
- **Session**: `useSession()` gives `user` (`role`, `displayName`, `startingPointId`). Balance and wallet count: `useLive()`.
- **CSS**: one or more `.css` files inside the feature folder, imported by the page, every class prefixed with the feature name (`campus-…`, `wallet-…`). Use the variables in `tokens.css` only; minimum text 12px, tap targets 44px.
- **Formatting**: `src/web/format.ts` (dates in Hong Kong time, points), `src/shared/crowd.ts` (`describeReports`), `src/shared/geo.ts` (`formatWalk`), `src/shared/constants.ts` (labels, rules, copy).
- **Worker**: fill in the handlers of your `src/worker/routes/<module>.ts`, keeping the exported name and paths. Use `c.var.db`, `c.var.now`, `c.var.user`, `requireUser(c)`, `requireHku(c)`, `readJson(c)`, `throw new ApiError(code, message, details?)` (`http.ts`); `bumpVersion(db)` after every write; helpers in `db.ts` (ledger, balance), `readings.ts` (crowd readings), `walletItems.ts` (create / map / find by code), `catalog.ts` (seed data). Respond with `c.json<ResponseType>(…)` using the types in `src/shared/types.ts`.
- **Pair devices**: while two devices are paired (`/pair`), `src/web/pair/engine.ts` mirrors route changes, scrolling, clicks, typing and writes between them, for every page, with no code in the pages. To stay mirrorable: use real `<a>` / `<button>` / form controls (give repeated controls distinct text, `aria-label` or `name`), keep filter state in the URL or in controls, and make every write through `api.*` (a paired follower does not send it; it receives the leader's result). Put `data-pair-ignore` on anything that must stay local to one device.
- **Tests**: Playwright specs are files in `tests/e2e/`; each test signs in with its own fresh email so specs do not depend on each other. `demo-script.spec.ts` is the class demo end to end. HTTP rules are tested by `tests/api/run.mjs`.
- When an endpoint changes, update `docs/API.md`, `src/shared/types.ts` and `tests/api/run.mjs` together.
