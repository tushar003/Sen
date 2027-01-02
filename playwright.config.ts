import { spawnSync } from 'node:child_process';
import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against `netlify dev` (the app, the API function and the
 * local Postgres), or against SEN_URL, e.g. the live site after a deploy.
 * SEN_PORT picks the local port (default 8888).
 *
 * Sen bot: Playwright also starts a fake OpenAI (e2e/fakeOpenAI.mjs) and, when it
 * starts `netlify dev` itself, points the API at it with a fake key. A server that
 * was already running keeps its own settings, so the screenshot test only runs
 * when SEN_E2E_FAKE_OPENAI=1 says this run started netlify dev with the fake.
 */
const port = process.env.SEN_PORT ?? '8888';
const baseURL = process.env.SEN_URL ?? `http://localhost:${port}`;
const FAKE_OPENAI_PORT = process.env.FAKE_OPENAI_PORT ?? '8899';
const fakeRun = process.env.SEN_E2E_FAKE_OPENAI === '1';

/** True when nothing listens on `port` (checked in a child Node, so the config stays synchronous). */
function portIsFree(port: string): boolean {
  const probe = `const s=require('net').createServer();s.once('error',()=>process.exit(1));s.listen(${Number(port)},()=>s.close(()=>process.exit(0)));`;
  return spawnSync(process.execPath, ['-e', probe]).status === 0;
}

// The screenshot test must only ever talk to the fake: so with SEN_E2E_FAKE_OPENAI=1,
// Playwright has to start netlify dev itself (with the fake key and URL in its env),
// never reuse one that is already running with its own settings.
if (fakeRun && !process.env.SEN_URL && !portIsFree(port)) {
  throw new Error(
    `SEN_E2E_FAKE_OPENAI=1 needs a free SEN_PORT (${port} is in use), so Playwright starts netlify dev with the fake OpenAI. Pick another SEN_PORT.`,
  );
}

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL, ...devices['iPhone 13'], browserName: 'chromium', trace: 'retain-on-failure' },
  webServer: process.env.SEN_URL
    ? undefined
    : [
        {
          command: 'node e2e/fakeOpenAI.mjs',
          url: `http://127.0.0.1:${FAKE_OPENAI_PORT}/calls`,
          env: { FAKE_OPENAI_PORT },
          reuseExistingServer: !fakeRun,
          timeout: 10_000,
        },
        {
          command: `npx netlify dev --port ${port}`,
          url: baseURL,
          reuseExistingServer: !fakeRun,
          timeout: 120_000,
          env: {
            OPENAI_API_KEY: 'fake-key-for-e2e',
            OPENAI_BASE_URL: `http://127.0.0.1:${FAKE_OPENAI_PORT}/v1`,
            OPENAI_MODEL: 'fake-model',
          },
        },
      ],
});
