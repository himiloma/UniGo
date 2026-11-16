import { defineConfig } from '@playwright/test';

// `npm run test:e2e` starts both dev servers (or reuses running ones).
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 402, height: 874 },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173/api/live',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
