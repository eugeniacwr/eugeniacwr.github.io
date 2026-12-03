import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const SITE = 'https://site.test/';
const FOLDER = path.join(import.meta.dirname, '..');

test.beforeEach(({ context }) => context.route(`${SITE}**`, (route) => {
  const { pathname } = new URL(route.request().url());
  const file = path.join(FOLDER, pathname.endsWith('/') ? `${pathname}index.html` : pathname);
  return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
}));

async function open(page) {
  const response = await page.goto(SITE);
  expect(response.status(), 'index.html loads').toBe(200);
}

const menuLink = (page, id) => page.locator(`nav a[href="#${id}"]`);
const prompt = (page) => page.locator('.hero-prompt a');
const heading = (page, id) => page.locator(`h2#${id}, #${id} h2`).first();

const scrollEnd = (page) => page.evaluate(() => new Promise((resolve) => {
  addEventListener('scrollend', () => resolve(), { once: true });
}));

test.describe('links', () => {
  for (const id of ['about', 'work', 'experience', 'skills', 'contact']) {
    test(`the menu leads to ${id}`, async ({ page }) => {
      await open(page);
      const arrived = scrollEnd(page);
      await menuLink(page, id).click();
      await arrived;
      await expect(heading(page, id)).toBeInViewport({ ratio: 0.95 });
    });
  }

  test('"Back to top" ends at the very top', async ({ page }) => {
    await open(page);
    await page.locator('footer a').click();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(page.locator('nav')).toBeInViewport({ ratio: 0.95 });
  });

  for (const [action, use] of [
    ['a click', (link) => link.click()],
    ['Enter', (link) => link.press('Enter')],
  ]) {
    test(`${action} on the prompt leads to About and focuses its heading`, async ({ page }) => {
      await open(page);
      await expect(prompt(page)).toBeVisible();
      const arrived = scrollEnd(page);
      await use(prompt(page));
      await arrived;
      await expect(heading(page, 'about')).toBeInViewport({ ratio: 0.95 });
      await expect(heading(page, 'about')).toBeFocused();
    });
  }
});

/** The text in <body> that a visitor can't see. */
const hiddenText = (page) => page.evaluate(() => {
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const hidden = [];
  while (texts.nextNode()) {
    const { data, parentElement } = texts.currentNode;
    const shows = parentElement.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    if (data.trim() && !shows) hidden.push(data.trim());
  }
  return hidden;
});

const expectNameLit = async (page) => {
  const signs = page.locator('.hero-name .sign');
  await expect(signs).toHaveCount(2);
  for (const sign of await signs.all()) await expect(sign).not.toHaveCSS('text-shadow', 'none');
};

test.describe('with scripts off', () => {
  test.use({ javaScriptEnabled: false });

  test('all text shows and the links work', async ({ page }) => {
    await open(page);
    expect(await hiddenText(page)).toEqual([]);
    await expectNameLit(page);
    for (const id of ['about', 'work', 'experience', 'skills', 'contact']) {
      await menuLink(page, id).click();
      await expect(heading(page, id)).toBeInViewport({ ratio: 0.95 });
    }
    await page.locator('footer a').click();
    await expect(page.locator('nav')).toBeInViewport({ ratio: 0.95 });
    await prompt(page).click();
    await expect(heading(page, 'about')).toBeFocused();
  });
});

test('with every script blocked, the name lights and the prompt arrives', async ({ page }) => {
  await page.route('**/*.js', (route) => route.abort());
  await open(page);
  const showSecond = (seconds) => page.evaluate((time) => {
    for (const animation of document.querySelector('.hero').getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = time;
    }
  }, seconds * 1000);

  await showSecond(2);
  await expectNameLit(page);
  await showSecond(4.5);
  await expect(prompt(page)).toBeVisible();
  await expect(prompt(page)).toHaveCSS('opacity', '1');
  expect(await hiddenText(page)).toEqual([]);
  await prompt(page).click();
  await expect(heading(page, 'about')).toBeFocused();
});

test('the menu stays put when the fonts arrive late', async ({ page }) => {
  let sendFonts;
  const fontsMaySend = new Promise((resolve) => { sendFonts = resolve; });
  await page.route('**/*.woff2', async (route) => {
    await fontsMaySend;
    await route.fallback();
  });
  await page.goto(SITE, { waitUntil: 'domcontentloaded' });
  const places = () => page.locator('nav a').evaluateAll((links) => links.map((link) => link.getBoundingClientRect().x));
  await page.waitForTimeout(500);
  const before = await places();
  sendFonts();
  await page.waitForFunction(() => document.fonts.check('18px Figtree'));
  await page.evaluate(() => document.fonts.ready);
  expect(await places()).toEqual(before);
});

test.describe('section animations', () => {
  const row = (page) => page.locator('#experience [data-fx=row]').first();
  const tile = (page) => page.locator('#work .tile').first();

  const jumpTo = (element) => element.evaluate(async (target) => {
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
    for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
  });
  const expectWaiting = (element) => expect(element).toHaveAttribute('data-fx-on', 'wait');
  const expectFinal = async (element) => {
    await expect(element).not.toHaveAttribute('data-fx-on');
    expect(await element.evaluate((target) => target.getAnimations({ subtree: true }).length)).toBe(0);
  };
  const expectToPlayInView = async (page, element) => {
    const played = page.waitForFunction((target) => target.dataset.fxOn === 'play', await element.elementHandle());
    await jumpTo(element);
    await played;
    await expectFinal(element);
  };

  for (const [name, element] of [['an Experience row', row], ['a work tile', tile]]) {
    test(`${name} waits below the screen, plays in view, then is done`, async ({ page }) => {
      await open(page);
      await expectWaiting(element(page));
      await expectToPlayInView(page, element(page));
      await jumpTo(page.locator('.hero'));
      await jumpTo(element(page));
      expect(await element(page).getAttribute('data-fx-on')).toBeNull();
    });
  }

  test('a row that was skipped plays on return, and its text shows', async ({ page }) => {
    await open(page);
    await expectWaiting(row(page));
    await jumpTo(page.locator('footer'));
    await expect(page.locator('#contact h2')).not.toHaveAttribute('data-fx-on');
    await expectWaiting(row(page));
    await expectToPlayInView(page, row(page));
    for (const text of await row(page).locator('> *').all()) await expect(text).toHaveCSS('opacity', '1');
  });

  test('after a reload part-way down, only the sections below still play', async ({ page }) => {
    await open(page);
    await jumpTo(page.locator('#experience .timeline').first());
    await page.reload();
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(1000);

    const hello = page.locator('#contact h2');
    await expectWaiting(hello);
    const unfinished = await page.evaluate(() => [...document.querySelectorAll('[data-fx-on]')]
      .filter((element) => element.getBoundingClientRect().top < innerHeight)
      .map((element) => element.textContent.trim()));
    expect(unfinished).toEqual([]);
    await expectToPlayInView(page, hello);
  });

  test('on a very tall screen, the last heading isn\'t left waiting', async ({ page }) => {
    await page.setViewportSize({ width: 2160, height: 3840 });
    await open(page);
    await jumpTo(page.locator('footer'));
    await expectFinal(page.locator('#contact h2'));
  });

  test('a menu link shows the text of its rows at once', async ({ page }) => {
    await open(page);
    await expectWaiting(row(page));
    await menuLink(page, 'experience').click();
    for (const text of await row(page).locator('> *').all()) {
      expect(await text.evaluate((element) => element.getAnimations().length)).toBe(0);
      await expect(text).toHaveCSS('opacity', '1');
    }
  });

  test('with reduced motion, nothing waits or plays', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await jumpTo(row(page));
    await expect(page.locator('[data-fx-on]')).toHaveCount(0);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
});

test.describe('fit', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  for (const width of [360, 480, 560, 561, 768, 1024, 1120, 1121, 1440, 1920]) {
    test(`no sideways scroll at ${width} px wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page);
      const scrolled = await page.evaluate(() => {
        scrollTo({ left: 1000, behavior: 'instant' });
        return scrollX;
      });
      expect(scrolled).toBe(0);
    });
  }

  for (const [width, height] of [[1366, 620], [360, 601], [844, 390], [667, 320]]) {
    test(`the first screen holds the menu, name and prompt at ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page);
      const parts = [page.locator('nav'), page.locator('.hero-name'), prompt(page)];
      const [menu, name, invite] = await Promise.all(parts.map((part) => part.boundingBox()));
      expect(menu.y).toBeGreaterThanOrEqual(0);
      expect(name.y).toBeGreaterThanOrEqual(menu.y + menu.height);
      expect(invite.y).toBeGreaterThanOrEqual(name.y + name.height);
      expect(invite.y + invite.height).toBeLessThanOrEqual(height);
      for (const sign of await page.locator('.sign').all()) await expect(sign).toBeInViewport({ ratio: 0.95 });
    });
  }

  test('the hero ends at the bottom of a tall phone screen', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 960 });
    await open(page);
    const hero = await page.locator('.hero').boundingBox();
    expect(hero.y + hero.height).toBe(960);
  });
});
