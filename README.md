# UniGo

A web app for HKU students: see how busy campus study and eating spots are, report conditions to earn points, redeem rewards, and find nearby places with student offers. Course project; all data is demo data, and only Chi Wah's indoor map is real.

Live: https://unigo.easytrans.io

**Stack:** Vite + React (`src/web`), Cloudflare Worker + Durable Object SQLite (`src/worker`).

```sh
npm ci
npm run dev        # http://localhost:5173
```

Sign in with any `@connect.hku.hk` email; the code is shown on screen. More in [`docs/`](docs/).
