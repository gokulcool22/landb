const { test, expect } = require('@playwright/test');

const PHONE = '919025284259';
let problems;

test.beforeEach(async ({ page, baseURL }) => {
  problems = [];
  page.on('pageerror', e => problems.push('script error: ' + e.message));
  page.on('response', r => { if (r.url().startsWith(baseURL) && r.status() >= 400) problems.push(r.status() + ' ' + r.url()); });
  // only this site: visitor statistics and other outside addresses are not contacted
  await page.route(u => !u.href.startsWith(baseURL) && u.protocol.startsWith('http'), r => r.abort());
  await page.addInitScript(() => { try { sessionStorage.setItem('introSeen', '1'); } catch (e) {} });
});
test.afterEach(() => { expect(problems).toEqual([]); });

const open = page => page.goto('/index.html', { waitUntil: 'load' });
const isPhone = info => info.project.name === 'phone';
// resolves once the page has stayed still for a quarter of a second
const scrollSettled = page => page.evaluate(() => new Promise(done => {
  let last = scrollY, since = performance.now();
  (function look() {
    if (scrollY !== last) { last = scrollY; since = performance.now(); }
    if (performance.now() - since > 250) done(); else requestAnimationFrame(look);
  })();
}));
async function scrollThrough(page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 600) {
    await page.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), y);
    await page.waitForTimeout(80);
  }
}

test('every photo loads and nothing scrolls sideways', async ({ page }) => {
  await open(page);
  await scrollThrough(page);
  // photos in the sideways swipe rows load only once swiped to
  await page.evaluate(async () => {
    for (const i of document.images) if (i.offsetParent && i.src && !i.complete) { i.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'center' }); await new Promise(r => setTimeout(r, 60)); }
  });
  await expect.poll(() => page.evaluate(() => [...document.images]
    .filter(i => i.offsetParent && i.src && !(i.complete && i.naturalWidth)).map(i => i.src))).toEqual([]);
  // against the set screen width: phone browsers zoom out to fit wide content, so innerWidth grows with it
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('the menu goes to each section', async ({ page }, info) => {
  await open(page);
  for (const id of ['services', 'works', 'gallery', 'about', 'process', 'contact']) {
    if (isPhone(info)) {
      await page.locator('#burger').click();
      await expect(page.locator('#links')).toHaveClass(/open/);
    }
    await page.locator(`#links a[href="#${id}"]`).or(page.locator('#navCta').filter({ visible: id === 'contact' })).first().click({ noWaitAfter: true });
    if (isPhone(info)) await expect(page.locator('#links')).not.toHaveClass(/open/);
    await expect(page.locator('#' + id)).toBeInViewport({ timeout: 10000 });
    await scrollSettled(page);   // jumping back mid-glide would leave the page partway down
    await expect(page.locator('#' + id)).toBeInViewport();
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  }
});

test('gallery filter and large photo view work', async ({ page }) => {
  await open(page);
  const items = page.locator('.gitem:visible');
  await page.locator('#gfil .chip[data-gf="commercial"]').click();
  await expect(page.locator('#gfil .chip[data-gf="commercial"]')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => items.count()).toBe(3);
  await items.first().click();
  const photo = page.locator('#lbI');
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate(i => i.naturalWidth)).toBeGreaterThan(300);
  await page.keyboard.press('Escape');
  await expect(photo).toBeHidden();
});

test('every wardrobe finish can be chosen', async ({ page }) => {
  await open(page);
  const dots = page.locator('.wp-dot');
  await expect(dots).toHaveCount(5);
  for (let i = 0; i < 5; i++) {
    const key = await dots.nth(i).getAttribute('data-f');
    await dots.nth(i).click();
    await expect(dots.nth(i)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => page.locator('#wpImg').evaluate(im => im.currentSrc)).toContain('wr-' + key);
  }
  await expect(page.locator('.wp-layer')).toHaveCount(0);
});

test('call and WhatsApp links use the right number', async ({ page }) => {
  await open(page);
  const links = await page.evaluate(() => [...document.querySelectorAll('a[href^="tel:"],a[href*="wa.me"]:not(#pamShare)')].map(a => a.getAttribute('href')));
  expect(links.length).toBeGreaterThan(4);
  for (const href of links) expect(href).toContain(PHONE);
});

test('the chat answers questions', async ({ page }, info) => {
  await open(page);
  await page.locator('#cbBtn').click();
  const cases = [
    ['Do you make modular kitchens?', /Modular kitchens/],
    ['How much does it cost?', /no fixed price list/],
    ['Where are you located?', /Tamil Nadu, Kerala and Karnataka/],
  ];
  for (const [question, answer] of cases) {
    await page.locator('#cbIn').fill(question);
    await page.locator('#cbForm button').click();
    await expect(page.locator('#cbLog .cb-m.me').last()).toHaveText(question);
    await expect(page.locator('#cbLog')).toContainText(answer);
  }
  await page.locator('.cb-close').click();
  await expect(page.locator('#cbPanel')).toBeHidden();
});

test('the sketch opens to the finished photo', async ({ page }) => {
  await open(page);
  const top = share => page.evaluate(s => {
    const r = document.querySelector('.s2r-pic').getBoundingClientRect();
    scrollTo({ top: scrollY + r.top - innerHeight * s, behavior: 'instant' });
  }, share);
  await top(0.85);
  await expect(page.locator('#s2r')).toHaveClass(/\bon\b/);
  await top(0.02);
  await expect(page.locator('#s2r')).not.toHaveClass(/\bon\b/);
});

test('phone slideshow changes slides', async ({ page }, info) => {
  test.skip(!isPhone(info), 'phones only');
  await open(page);
  await page.locator('.ct').nth(2).click();
  await expect(page.locator('.cs').nth(2)).toHaveClass(/\bon\b/);
  await expect.poll(() => page.locator('.cs').nth(2).locator('img').evaluate(i => i.naturalWidth)).toBeGreaterThan(300);
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('content shows without movement', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-01-02T06:00:00Z'));
    await open(page);
    await expect(page.locator('#s2r')).not.toHaveClass(/\bon\b/);
    await expect(page.locator('.ny-t:visible')).toContainText('Happy New Year');
    await expect(page.locator('.ny-f')).toHaveCount(0);
    await expect(page.locator('h1:visible')).toContainText('Rooms shaped by');
  });
});

test.describe('New Year greeting', () => {
  test('plays once per visit, lets taps through and clears itself away', async ({ page }, info) => {
    await page.clock.setFixedTime(new Date('2027-01-07T18:29:00Z'));
    await open(page);
    const layers = page.locator('.ny');
    await expect(layers).toHaveCount(isPhone(info) ? 1 : 3);
    await expect(page.locator('.ny-t:visible')).toContainText('Happy New Year2027');
    const blocked = await page.locator('.ny').first().evaluate(o => {
      const r = o.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 3);
      return !!hit.closest('.ny');
    });
    expect(blocked).toBe(false);
    await expect(layers).toHaveCount(0, { timeout: 9000 });
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(1500);
    await expect(layers).toHaveCount(0);
  });
  test('is gone from 8 January, India time', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-01-07T18:31:00Z'));
    await open(page);
    await page.waitForTimeout(1500);
    await expect(page.locator('.ny')).toHaveCount(0);
  });
});
