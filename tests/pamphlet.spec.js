const { test, expect } = require('@playwright/test');
const fs = require('fs');

// a stand-in for the phone's share menu: records what it is given, then finishes as told
const shareMenu = (page, outcome) => page.addInitScript(outcome => {
  window.shared = [];
  navigator.canShare = d => !!(d.files && d.files.length);
  navigator.share = async d => {
    const f = d.files[0], head = await f.slice(0, 5).text();
    window.shared.push({ name: f.name, type: f.type, size: f.size, head });
    if (outcome !== 'ok') throw new DOMException('x', outcome);
  };
}, outcome);

test.beforeEach(async ({ page, context, baseURL }) => {
  await context.route(u => !u.href.startsWith(baseURL) && u.protocol.startsWith('http'), r => r.fulfill({ body: 'outside' }));
  await page.addInitScript(() => { try { sessionStorage.setItem('introSeen', '1'); } catch (e) {} });
});
const open = page => page.goto('/index.html', { waitUntil: 'load' });
const size = fs.statSync(__dirname + '/../files/lumen-and-archue-pamphlet.pdf').size;

test('downloads the PDF', async ({ page }) => {
  await open(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#pamGet').click()]);
  expect(download.suggestedFilename()).toBe('Lumen-and-Archue-pamphlet.pdf');
  expect(fs.statSync(await download.path()).size).toBe(size);
});

test('phones share the PDF, computers open WhatsApp with a link', async ({ page, context }, info) => {
  await shareMenu(page, 'ok');
  const early = [];
  page.on('request', r => { if (r.url().endsWith('.pdf')) early.push(r.url()); });
  await open(page);
  expect(early).toEqual([]);   // not fetched until the section is near
  if (info.project.name === 'phone') {
    await page.locator('#pamShare').click();
    await expect.poll(() => page.evaluate(() => window.shared)).toEqual([{ name: 'Lumen-and-Archue-pamphlet.pdf', type: 'application/pdf', size, head: '%PDF-' }]);
    expect(context.pages().length).toBe(1);
  } else {
    const [tab] = await Promise.all([context.waitForEvent('page'), page.locator('#pamShare').press('Enter')]);
    await expect.poll(() => decodeURIComponent(tab.url())).toContain('lumenandarchue.vercel.app/files/lumen-and-archue-pamphlet.pdf');
    expect(await page.evaluate(() => window.shared)).toEqual([]);
  }
});

test.describe('on phones', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'phone', 'phones only'));
  for (const [name, outcome, leaves] of [
    ['closing the share menu does nothing', 'AbortError', false],
    ['a failed share opens the WhatsApp link', 'DataError', true],
  ]) test(name, async ({ page }) => {
    await shareMenu(page, outcome);
    await open(page);
    await page.locator('#pamShare').click();
    if (leaves) await page.waitForURL(/wa\.me/);
    else {
      await expect.poll(() => page.evaluate(() => window.shared.length)).toBe(1);
      await page.waitForTimeout(300);
      expect(page.url()).toContain('index.html');
    }
  });
  test('asks for a second tap when the PDF was slow to load', async ({ page }) => {
    await shareMenu(page, 'NotAllowedError');
    await open(page);
    await page.locator('#pamShare').click();
    await expect(page.locator('.pam-note')).toContainText('Tap Share again');
  });
});

test('the chat leads to the pamphlet', async ({ page }) => {
  await open(page);
  await page.locator('#cbBtn').click();
  await page.locator('#cbIn').fill('do you have a brochure?');
  await page.locator('#cbIn').press('Enter');
  await page.getByRole('button', { name: 'See the pamphlet' }).click();
  await expect(page.locator('#cbPanel')).toBeHidden();
  await expect(page.locator('#pamGet')).toBeInViewport({ timeout: 10000 });
});
