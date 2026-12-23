import { defineConfig, devices } from '@playwright/test';

const CI = !!process.env.CI;
const URL = 'http://127.0.0.1:8787';

export default defineConfig({
  testDir: 'tests',
  // Every test opens its own room, so none of them can get in another's way.
  fullyParallel: true,
  workers: 4,
  forbidOnly: CI,
  // The retry is only there to record a trace. A test that needed it still fails the run.
  retries: CI ? 1 : 0,
  failOnFlakyTests: CI,
  reporter: CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',

  // Longer than the 5 seconds a busy test machine once stood still for.
  expect: { timeout: 10_000 },

  use: {
    ...devices['iPhone 13'],
    browserName: 'chromium',
    // Sharp enough to read a QR code from a screenshot, and quicker to draw than the real 3.
    deviceScaleFactor: 2,
    baseURL: URL,
    actionTimeout: 5_000,
    // Most tests are about the game, and run faster when nothing moves. movement.spec.ts turns it on.
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  // The real thing: the built app, served by the room server. If a server is already running here,
  // it is used as it is, with whatever was last built.
  webServer: {
    command: 'pnpm build && pnpm --filter @whochng/server run dev',
    cwd: '..',
    url: URL,
    reuseExistingServer: !CI,
    timeout: 120_000,
  },
});
