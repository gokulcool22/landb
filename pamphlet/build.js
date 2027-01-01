// Makes files/lumen-and-archue-pamphlet.pdf from pamphlet.html. Needs Playwright with Chromium.
const { chromium } = require('playwright');
const path = require('path');
const { pathToFileURL } = require('url');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.join(__dirname, 'pamphlet.html')).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: path.join(__dirname, '../files/lumen-and-archue-pamphlet.pdf'), preferCSSPageSize: true, printBackground: true, tagged: true });
  await browser.close();
})();
