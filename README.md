# UniGo

A phone-sized web app for HKU students: see how busy campus study and eating areas are, report conditions, earn points, redeem rewards and find off-campus places with student offers. Course project; all data is demo data.

- Frontend: Vite + React 18 + React Router, plain CSS with design tokens (`src/web`).
- Backend: one Cloudflare Worker (Hono) with all data in a single SQLite-backed Durable Object (`src/worker`).
- Docs: [`docs/DECISIONS.md`](docs/DECISIONS.md) (source of truth), [`docs/API.md`](docs/API.md) (HTTP contract), [`docs/ROUTES.md`](docs/ROUTES.md) (routes, page files, conventions), [`src/web/ui/README.md`](src/web/ui/README.md) (UI kit).

## Run locally

Needs Node 20 or newer.

```sh
npm install
npm run dev          # Worker on :8787 (wrangler dev) + Vite on :5173 with /api proxied
```

Open http://localhost:5173. Sign in with any `@connect.hku.hk` address; the 6-digit code appears on screen as a "Simulated email". Local data is kept in `.wrangler/` (delete the folder to start fresh). `http://localhost:5173/kit` shows the UI kit.

| Script | What it does |
|---|---|
| `npm run dev` | Worker and Vite dev servers together |
| `npm run build` | Build the SPA to `dist/` |
| `npm run typecheck` | Type-check web, worker and node-side code |
| `npm run test:unit` | Unit test of the crowd aggregation (`node --test`) |
| `npm run test:e2e` | Playwright tests (starts or reuses the dev servers). First time: `npx playwright install chromium` |
| `npm run deploy` | Build, then `wrangler deploy` |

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
docs/            DECISIONS.md, API.md, ROUTES.md
seed/            seed data (bundled into the Worker)
public/assets/   logo and photos
src/shared/      types, constants, crowd + walking maths (web and worker)
src/worker/      index.ts (entry), do.ts (Durable Object + API app), db.ts, catalog.ts, routes/
src/web/         main.tsx, App.tsx, api.ts, session.tsx, live.tsx, ui/, features/
tests/e2e/       Playwright specs
```
