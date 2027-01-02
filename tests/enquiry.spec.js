const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page, baseURL }) => {
  await page.route(u => !u.href.startsWith(baseURL) && u.protocol.startsWith('http'), r => r.abort());
  await page.addInitScript(() => { try { sessionStorage.setItem('introSeen', '1'); } catch (e) {} });
  await page.goto('/index.html', { waitUntil: 'load' });
});
const phoneOnly = info => test.skip(info.project.name !== 'phone', 'phones only');
const pick = (page, name) => page.locator('#enqO').getByRole('button', { name, exact: true }).click();
const message = async page => new URL(await page.locator('#enqGo').getAttribute('href'));

test('three taps write the WhatsApp message', async ({ page }, info) => {
  phoneOnly(info);
  await expect(page.locator('#enqGo')).toBeHidden();
  for (const choice of ['Kitchen', '2 BHK', 'In 1 to 3 months']) await pick(page, choice);
  const text = "Hello Lumen & Archue, I'd like to enquire about a modular kitchen for a 2 BHK home. I'd like to start in 1 to 3 months.";
  await expect(page.locator('#enqM')).toHaveText(text);
  await expect(page.locator('#enqGo')).toBeVisible();
  const url = await message(page);
  expect(url.pathname).toBe('/919025284259');
  expect(url.searchParams.get('text')).toBe(text);
});

test('going back changes an answer, and every kind of work gives a clean message', async ({ page }, info) => {
  phoneOnly(info);
  await pick(page, 'Wardrobe');
  await page.locator('#enqBack').click();
  await expect(page.locator('#enqBack')).toBeHidden();
  const kinds = await page.locator('#enqO button').allTextContents();
  expect(kinds.length).toBe(7);
  for (const kind of kinds) {
    await pick(page, kind);
    await pick(page, 'Not sure yet');
    await pick(page, 'Just planning');
    expect((await message(page)).searchParams.get('text')).toMatch(/^Hello Lumen & Archue, I'd like to enquire about [a-z ]+\. I'm just planning for now\.$/);
    for (let i = 0; i < 3; i++) await page.locator('#enqBack').click();
  }
});

test('phones lead with what we do and real projects; wider screens are unchanged', async ({ page }, info) => {
  const order = () => page.evaluate(() => [...document.querySelectorAll('main section[id]')].filter(s => s.offsetHeight).map(s => s.id).filter(i => !i.startsWith('hero')));
  const phone = ['works', 'enquire', 'services', 'finishes', 'gallery', 'about', 'process', 'pamphlet', 'contact'];
  const wide = ['services', 'works', 'finishes', 'gallery', 'about', 'process', 'pamphlet', 'contact'];
  if (info.project.name !== 'phone') return expect(await order()).toEqual(wide);
  expect(await order()).toEqual(phone);
  await expect(page.locator('.cine-what')).toBeInViewport();
  await expect(page.locator('.cine .cine-wa')).toBeInViewport();
  // turning a tablet sideways puts the sections back
  await page.setViewportSize({ width: 1100, height: 800 });
  await expect.poll(order).toEqual(wide);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(order).toEqual(phone);
});

test('the chat button does not cover the last line', async ({ page }) => {
  await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  const [line, button] = [await page.locator('.fcopy').boundingBox(), await page.locator('#cbBtn').boundingBox()];
  const text = await page.locator('.fcopy').evaluate(e => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return { right: b.right, bottom: b.bottom }; });
  expect(text.bottom <= button.y || text.right <= button.x, JSON.stringify({ line, text, button })).toBe(true);
});

test('folded lists open with a tap on phones', async ({ page }, info) => {
  phoneOnly(info);
  for (const [name, inside] of [['Everything we do', 'Custom Furniture'], ['Our three principles', 'Light as Material'], ['Our vision', 'We design spaces that welcome light'], ['Our promise to you', 'A fixed timeline']]) {
    const text = page.locator('.svc-all, .pillars, .vq, .prow').getByText(inside);
    await expect(text).toBeHidden();
    await page.getByRole('button', { name }).click();
    await expect(text).toBeVisible();
  }
});
