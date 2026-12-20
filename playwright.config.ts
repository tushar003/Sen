import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against `netlify dev` (the app, the API function and the
 * local Postgres), or against SEN_URL, e.g. the live site after a deploy.
 */
const baseURL = process.env.SEN_URL ?? 'http://localhost:8888';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL, ...devices['iPhone 13'], browserName: 'chromium', trace: 'retain-on-failure' },
  webServer: process.env.SEN_URL
    ? undefined
    : { command: 'npx netlify dev --port 8888', url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
