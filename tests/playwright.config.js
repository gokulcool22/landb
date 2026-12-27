const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: '.',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  timeout: 30000,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: 'http://127.0.0.1:8161', screenshot: 'only-on-failure' },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: { command: 'python3 -m http.server 8161 --bind 127.0.0.1 --directory ..', url: 'http://127.0.0.1:8161/index.html', reuseExistingServer: !process.env.CI, stderr: 'ignore' },
});
