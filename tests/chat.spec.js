const { test, expect } = require('@playwright/test');
const { questions, meets } = require('./chat-questions');

test.use({ contextOptions: { reducedMotion: 'reduce' } });   // replies appear without the typing dots
let errors;
test.beforeEach(async ({ page, baseURL }) => {
  errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(u => !u.href.startsWith(baseURL) && u.protocol.startsWith('http'), r => r.abort());
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.locator('#cbBtn').click();
});
test.afterEach(() => { expect(errors).toEqual([]); });

const replies = page => page.locator('#cbLog .cb-m.bot[data-topic]');
async function ask(page, text) {
  const before = await replies(page).count();
  await page.locator('#cbIn').fill(text);
  await page.locator('#cbIn').press('Enter');
  await expect(replies(page)).toHaveCount(before + 1);
  return replies(page).last();
}
const whatsApp = async link => decodeURIComponent((await link.getAttribute('href')).split('text=')[1]);

test('answers the list of visitor questions', async ({ page }) => {
  test.setTimeout(60000);
  const wrong = [];
  for (const { q, want } of questions) {
    // each question starts fresh, so an earlier one cannot help it
    await page.evaluate(() => [...document.querySelectorAll('#cbQuick button')].find(b => b.textContent === 'Services').click());
    await expect(replies(page).last()).toHaveAttribute('data-topic', 'services');
    const got = (await (await ask(page, q)).getAttribute('data-topic')).split('+');
    if (!meets(want, got)) wrong.push(`${q} -> ${got.join('+')} (wanted ${want})`);
  }
  expect(wrong).toEqual([]);
});

test('answers two questions in one reply', async ({ page }) => {
  const r = await ask(page, 'cost of a kitchen in Chennai');
  await expect(r).toContainText('Modular kitchens');
  await expect(r).toContainText('On price: Every project is made around you');
  await expect(r.getByRole('button', { name: 'See kitchen photos' })).toHaveCount(1);
});

test('a follow-up keeps the room, and tapping a topic clears it', async ({ page }) => {
  await ask(page, 'do you make kitchens');
  const r = await ask(page, 'how much?');
  await expect(r).toHaveAttribute('data-topic', 'kitchen+pricing');
  await expect(r).toContainText('For a modular kitchen:');
  const c = await ask(page, 'your number please');
  expect(await whatsApp(c.locator('a', { hasText: 'WhatsApp us' }))).toMatch(/a modular kitchen\..*your number please/);
  await page.locator('#cbQuick button', { hasText: 'Location' }).click();
  await expect(replies(page).last()).toHaveAttribute('data-topic', 'location');
  await expect(await ask(page, 'how much?')).toHaveAttribute('data-topic', 'pricing');
});

test('when unsure it offers the closest topics and WhatsApp', async ({ page }) => {
  const r = await ask(page, 'kitcenette');
  await expect(r).toHaveAttribute('data-topic', 'fallback');
  const link = r.locator('a', { hasText: 'WhatsApp us' });
  expect(await whatsApp(link)).toContain('kitcenette');
  await r.getByRole('button', { name: 'Kitchens' }).click();
  await expect(replies(page).last()).toHaveAttribute('data-topic', 'kitchen');
});

test('offers a call back after three questions', async ({ page }) => {
  for (const q of ['kitchens', 'price', 'where']) await ask(page, q);
  await expect(page.locator('.cb-lead')).toBeVisible();
  await page.locator('.cb-lead button').click();
  await expect(page.locator('.cb-lead-e')).toContainText('10-digit');
});
