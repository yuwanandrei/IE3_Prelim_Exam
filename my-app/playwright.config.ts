import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5173', headless: true },
  webServer: [
    {
      // score my REAL backend (not json-server) on :8000
      command: 'npm run server',
      url: 'http://localhost:8000/api/books',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      // frontend pointed at the scored backend (Vite mode 'test' -> .env.test wins over .env)
      command: 'npx vite --mode test',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
});
