# UniGo

A phone-sized web app for HKU students: see how busy campus study and eating areas are, report conditions, earn points, redeem rewards and find off-campus places with student offers. Course project; all data is demo data.

- Frontend: Vite + React 18 + React Router, plain CSS with design tokens (`src/web`).
- Backend: one Cloudflare Worker (Hono) with all data in a single SQLite-backed Durable Object (`src/worker`).
- Docs: [`docs/DEMO-SCRIPT.md`](docs/DEMO-SCRIPT.md) (presenter script), [`docs/DECISIONS.md`](docs/DECISIONS.md) (rules and added screens; the Figma prototype is the source of truth for every screen it contains), [`docs/API.md`](docs/API.md) (HTTP contract), [`docs/ROUTES.md`](docs/ROUTES.md) (routes, page files, conventions), [`src/web/ui/README.md`](src/web/ui/README.md) (UI kit).

## Run locally

Needs Node 20 or newer.

```sh
npm ci
npm run dev          # Worker on :8787 (wrangler dev) + Vite on :5173 with /api proxied
```

Open http://localhost:5173. You land on Home at once: a visitor is signed in automatically on a fresh HKU demo account ("Student", 110 points). To see the sign-in screens, use Profile -> Sign out: then sign in with any `@connect.hku.hk` address (the 6-digit code appears on screen as a "Simulated email"); any other address signs in as a guest. That browser keeps showing Welcome until its site data is cleared (localStorage `unigo.manualSignIn`). Local data is kept in `.wrangler/` (delete the folder, or use `/demo` -> Reset demo data, to start fresh). `http://localhost:5173/kit` shows the UI kit.

| Script | What it does |
|---|---|
| `npm run dev` | Worker and Vite dev servers together |
| `npm run build` | Build the SPA to `dist/` |
| `npm run typecheck` | Type-check web, worker and node-side code |
| `npm run test:unit` | Unit test of the crowd aggregation (`node --test`; runs the TypeScript file directly, so it needs Node 22.18 or newer) |
| `npm run test:api` | HTTP test of every endpoint against `http://localhost:8787` (start `npm run dev` first). **Resets all data** on that server; refuses non-local hosts |
| `npm run test:e2e` | Playwright tests (starts or reuses the dev servers). First time: `npx playwright install chromium`. The demo spec resets all data |
| `npm run deploy` | Build, then `wrangler deploy` |

Tests that depend on time passing (30-minute cooldown, 7-day reward limit, expiry, ended offers) use a test clock: `npm run dev:api` starts the Worker with `TEST_CLOCK=1`, and only then a request may set its own time with the `X-UniGo-Test-Now` header. The deployed Worker has no such variable and ignores the header.

## Demo

- [`docs/DEMO-SCRIPT.md`](docs/DEMO-SCRIPT.md): the 5-minute presenter script (two devices plus the `/demo` tools).
- `/demo` (public; Profile -> Demo tools): reset the data, simulate other students' reports, see the staff PIN (`2580`) and recent sign-in codes.
- `/staff` (public, PIN): the merchant page that marks a coupon or voucher as used.
- `npx playwright test tests/e2e/demo-script.spec.ts` runs the whole script as one test with a student, an observer, a staff member and a guest in separate browser contexts.
- In Campus and Report & Earn go indoors for Chi Wah Learning Commons only, and Beyond Campus lists four places, as in the prototype.

## Pairing (phone drives, big screen mirrors)

Open `/pair` on two devices (Profile -> "Pair devices", or the address itself), type the same 6-digit number on both, and they mirror each other until one of them taps the **Paired** pill -> Unpair (or 6 hours pass without use). The second device is signed in as the first one's user. Presenter steps: [`docs/DEMO-SCRIPT.md`](docs/DEMO-SCRIPT.md); endpoints: "Pair devices" in [`docs/API.md`](docs/API.md).

How it works (`src/web/pair/`, `src/worker/routes/pair.ts`):

- **Transport**: no WebSockets. Each device posts its events to the Durable Object at once and polls for the other's every 250 ms. A heartbeat every 2 s carries the current route, so a device that reloaded or slept catches up. After 2 minutes without any use both slow down (to a poll every 0.6 s, then every 1.5 s after 10 minutes) so a pair left on does not eat the Worker's request quota; the first tap restores full speed.
- **Who leads**: whichever device was touched last. The other one is "following": it replays what it receives and publishes nothing that is merely a consequence of the replay (navigation, scrolling), which is what prevents echo loops.
- **What is mirrored**: route changes (push / replace / back / forward, captured at the History API), scroll position as a ratio, clicks, typing, checkbox / radio / select changes, Escape and arrow keys. An element is described by `data-testid`, id, name, link `href`, `aria-label` or its text, plus its position in the DOM as a fallback (`target.ts`), and the follower waits up to 2 s for it to appear.
- **Writes happen once**: `api.ts` sends a POST / PATCH / PUT only on the leading device and publishes the response; the same call made on the follower by the replayed tap waits for that response and continues as if it had made the request itself. So one report, one redemption, one claim, and both screens show the same result.
- **Not mirrored**: hover and focus styles, text selection, the on-screen keyboard, dragging a scrollbar with the mouse (wheel, trackpad and touch scrolling are), anything on the Pair screen and the Paired pill themselves, the Report trackpad (each device steers its own pointer; the selected area is in the URL and is mirrored), links that open another tab (OpenRice, Maps), and the QR hand-off to `/staff` on a third device. Use one device at a time: tapping both at once can leave them on different screens until the next tap.
- **Demo-grade security**: anyone who enters the number during the two-minute wait joins the room and is signed in as that user. Fine for a classroom, not for real accounts.

## Deploy (Cloudflare Workers Builds)

The repository deploys with no manual resource creation: `wrangler.jsonc` declares the static assets, the Durable Object with its SQLite migration, and the custom domain `unigo.easytrans.io`.

1. Cloudflare dashboard -> Workers & Pages -> Create -> Import a repository -> pick this GitHub repo. Worker name: `unigo`.
2. Build command: `npm run build`
3. Deploy command: `npx wrangler deploy`
4. Every push to the production branch builds and deploys. The zone `easytrans.io` must be in the same Cloudflare account; the custom domain and its DNS record are created by the deploy.

Manual deploy from a machine logged in to Cloudflare: `npm run deploy`.

To reset the live demo data, open `/demo` in the app.

## Layout

```
docs/            DECISIONS.md, API.md, ROUTES.md, DEMO-SCRIPT.md
seed/            seed data (bundled into the Worker)
public/assets/   logo and photos
src/shared/      types, constants, crowd + walking maths (web and worker)
src/worker/      index.ts (entry), do.ts (Durable Object + API app), db.ts, catalog.ts, routes/
src/web/         main.tsx, App.tsx, api.ts, session.tsx, live.tsx, ui/, pair/ (device mirroring), features/
tests/api/       HTTP test of the whole API (plain Node script)
tests/e2e/       Playwright specs, including the class demo (demo-script.spec.ts) and pairing (pair.spec.ts)
```
