import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  use: {
    baseURL: 'http://localhost:4173',
    timezoneId: 'Asia/Kolkata',
    // Set PW_CHANNEL=chrome to use an installed Chrome instead of Playwright's Chromium.
    channel: process.env.PW_CHANNEL,
    viewport: { width: 1440, height: 1240 },
  },
  projects: [
    { name: 'desktop', testIgnore: /mobile/, use: { browserName: 'chromium' } },
    { name: 'mobile', testMatch: /mobile/, use: { ...devices['Pixel 7'], channel: process.env.PW_CHANNEL } },
  ],
  webServer: { command: 'npm run build && npm run preview -- --port 4173 --strictPort', port: 4173, reuseExistingServer: true },
})
