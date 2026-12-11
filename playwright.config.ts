import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests: start the real API (against its own E2E database) and the Vite dev server,
 * then drive Chromium through the main user journeys.
 */
const E2E_DB = process.env.E2E_DATABASE_URL ?? 'postgresql://realand:realand@localhost:5432/realand_e2e_test';
const API_PORT = 3100;
const WEB_PORT = 5174;

process.env.E2E_DATABASE_URL = E2E_DB;

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /mobile\.spec\.ts/ },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: [
    {
      command: 'npx ts-node --transpile-only src/main.ts',
      cwd: './apps/api',
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        DATABASE_URL: E2E_DB,
        PORT: String(API_PORT),
        JWT_SECRET: 'e2e-secret-0123456789abcdef',
        CORS_ORIGINS: `http://localhost:${WEB_PORT}`,
        LOGIN_RATE_LIMIT: '1000',
      },
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort`,
      cwd: './apps/web',
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { VITE_API_PROXY: `http://localhost:${API_PORT}` },
    },
  ],
});
