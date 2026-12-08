import { defineConfig, devices } from '@playwright/test';

const port = '4317';
const baseURL = 'http://127.0.0.1:' + port;

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  forbidOnly: Boolean(process.env.CI),
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm start',
    url: baseURL,
    env: { HOST: '127.0.0.1', PORT: port },
    reuseExistingServer: false,
  },
});
