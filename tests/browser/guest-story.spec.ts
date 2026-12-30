import { expect, test } from '@playwright/test';

test('a stay at the house leads to a personalised reservation', async ({ page }) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/');
  const views = page.locator('.walk-views button');
  await expect(views).toHaveCount(4);
  await page.locator('.house-walk').evaluate(walk => {
    const distance = walk.clientHeight - walk.firstElementChild!.clientHeight;
    window.scrollTo({top: 2 * distance / 3, behavior: 'instant'});
  });
  await expect(views.nth(2)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('h1')).toHaveText('One long table.');
  await views.first().click();
  await expect(views.first()).toHaveAttribute('aria-pressed', 'true');
  await page.emulateMedia({reducedMotion:'reduce'});
  await views.last().press('Enter');
  await expect(page.locator('h1')).toHaveText('Wake to the hills.');
  await page.locator('.hero-reservation').click();
  await page.locator('select[name="event"]').selectOption('celebration');
  await page.locator('select[name="guestCount"]').selectOption('24');
  await expect(page.locator('[data-plan-size]')).toHaveText('Up to 24 guests');
  await expect(page.locator('[data-scene-photo].active')).toHaveAttribute('src', /house-table/);
  await page.locator('select[name="event"]').selectOption('workshop');
  await expect(page.locator('[data-scene-photo].active')).toHaveCount(0);
});

test('the house tour survives landscape rotation and rapid reverse scrolling', async ({page}) => {
  await page.goto('/');
  const views = page.locator('.walk-views button');
  await expect(views).toHaveCount(4);
  for (const [width, height] of [[390, 844], [844, 390], [568, 320], [320, 568]]) {
    await page.setViewportSize({width, height});
    const distance = await page.locator('.house-walk').evaluate(walk =>
      walk.clientHeight - walk.firstElementChild!.clientHeight
    );
    expect(distance).toBeGreaterThan(0);
    for (const index of [3, 1, 0]) {
      await page.evaluate(top => window.scrollTo({top, behavior: 'instant'}), distance * index / 3);
      await expect(views.nth(index)).toHaveAttribute('aria-pressed', 'true');
      await expect(views.nth(index)).toBeInViewport({ratio: 0.98});
    }
  }
});

test('comparison follows the same routes across the three views', async ({ page }) => {
  await page.setViewportSize({width:320, height:568});
  await page.goto('/migration/');
  for (const [view, path] of [['home', '/'], ['reservations', '/reservations/'], ['desk', '/staff/']]) {
    await expect(page.locator('[data-original-link]')).toHaveAttribute('href', 'https://sablefern-venue.vercel.app' + path);
    await expect(page.locator('[data-new-link]')).toHaveAttribute('href', path);
    for (const version of ['original', 'new']) {
      const image = page.locator('img[data-' + version + ']');
      await expect(image).toHaveAttribute('src', new RegExp(view + '.jpg$'));
      await image.evaluate(el => (el as HTMLImageElement).decode());
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.locator('[data-next]').click();
  }
  await expect(page.locator('input[value="home"]')).toBeChecked();
});
