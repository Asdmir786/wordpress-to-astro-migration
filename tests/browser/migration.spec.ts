import { randomUUID } from 'node:crypto';
import { devices, expect, test, type APIRequestContext } from '@playwright/test';

const routes = ['/', '/the-house/', '/gatherings/', '/food-and-table/', '/plan-your-visit/', '/reservations/'];
const baseURL = process.env.TEST_ORIGIN || 'http://127.0.0.1:4327';

function guest() {
  const key = randomUUID();
  return {
    key,
    fields: {
      event: 'retreat',
      date: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
      guestCount: 12,
      guestName: 'Nora Dunlin',
      guestEmail: `${key}@example.test`,
      guestPhone: '+1 202 555 0107',
    },
  };
}

async function demo(request: APIRequestContext) {
  const response = await request.post('/api/session', { data: { mode: 'demo' } });
  expect(response.ok()).toBeTruthy();
  expect(await response.json()).toMatchObject({ role: 'demo' });
}

test('old paths, media, 404, and private routes', async ({ page, request }) => {
  for (const route of routes) {
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.getByRole('navigation').first()).toBeVisible();
  }
  await page.goto('/');
  const images = await page.locator('main img').evaluateAll((nodes) => nodes.map((node) => (node as HTMLImageElement).currentSrc || (node as HTMLImageElement).src));
  expect(images.length).toBeGreaterThan(0);
  for (const source of images) expect((await request.get(source)).status()).toBe(200);
  expect((await request.get('/page-that-does-not-exist/')).status()).toBe(404);
  await page.goto('/staff/');
  await expect(page).toHaveURL(/\/login\//);
  expect((await request.get('/api/reservations')).status()).toBe(401);
  expect((await request.get('/api/editor/draft')).status()).toBe(401);
});

test('mobile reservation returns a staff-visible reference and matching receipt', async ({ browser }) => {
  const context = await browser.newContext({ ...devices['Pixel 7'], baseURL });
  try {
    const page = await context.newPage();
    await page.goto('/reservations/?occasion=unsupported');
    await expect(page.getByLabel('Reservation type')).toHaveValue('');
    await expect(page.getByLabel('Preferred date')).toHaveValue('');
    await expect(page.getByLabel('Group size')).toHaveValue('');
    await page.goto('/plan-your-visit/');
    const access = page.getByText('What if someone needs step-free access?', { exact: true });
    await access.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText(/Ask about the route from drop-off/)).toBeVisible();
    await page.goto('/gatherings/');
    await page.getByRole('link', { name: 'Request a workshop' }).click();
    await expect(page.getByLabel('Reservation type')).toHaveValue('workshop');
    const { fields } = guest();
    await page.getByLabel('Preferred date').fill(fields.date);
    await page.getByLabel('Group size').selectOption('12');
    await page.getByLabel('Full name').fill(fields.guestName);
    await page.getByLabel('Email address').fill(fields.guestEmail);
    await page.getByLabel('Phone number').fill(fields.guestPhone);
    const send = page.getByRole('button', { name: 'Send reservation request' });
    await page.route('**/api/reservations', route => route.abort('failed'), { times: 1 });
    await send.click();
    await expect(page.getByRole('alert')).toContainText('The connection dropped');
    await expect(page.getByLabel('Email address')).toHaveValue(fields.guestEmail);
    await expect(send).toBeEnabled();
    await send.click();
    await expect(page.getByRole('heading', { name: 'Request received' })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('[data-request-event]')).toHaveText('Workshop');
    await expect(page.locator('[data-request-size]')).toHaveText('Up to 12 guests');
    const reference = (await page.locator('[data-reference]').textContent())?.trim();
    expect(reference).toMatch(/^SF-[A-F0-9]+$/);

    await page.goto('/login/');
    await page.getByRole('button', { name: 'Open demo dashboard' }).click();
    await expect(page).toHaveURL(/\/staff\//);
    await expect(page.getByText(reference!, { exact: true }).first()).toBeVisible({ timeout: 12_000 });
    const recordPath = `/api/reservations?reference=${encodeURIComponent(reference!)}`;
    await expect.poll(async () => {
      const response = await context.request.get(recordPath);
      if (!response.ok()) return '';
      return JSON.stringify(await response.json());
    }, { timeout: 20_000 }).toMatch(new RegExp(`${reference!}.*sablefern\\.example`, 's'));
  } finally {
    await context.close();
  }
});

test('request replay keeps one reference and sessions cannot read each other’s records', async ({ browser }) => {
  const first = await browser.newContext({ baseURL });
  const second = await browser.newContext({ baseURL });
  try {
    const { key, fields } = guest();
    const create = (data: object) => first.request.post('/api/reservations', {
      data, headers: { 'Idempotency-Key': key, Origin: baseURL },
    });
    await demo(first.request);
    await demo(second.request);
    const response = await create(fields);
    const duplicate = await create(fields);
    expect(response.status()).toBe(201);
    expect(duplicate.status()).toBe(201);
    const { reference } = await response.json();
    expect(await duplicate.json()).toMatchObject({ reference });
    expect((await create({ ...fields, guestName: 'Another synthetic guest' })).status()).toBe(409);
    const path = `/api/reservations?reference=${encodeURIComponent(reference)}`;
    expect((await first.request.get(path)).headers()['cache-control']).toContain('no-store');
    expect((await second.request.get(path)).status()).toBe(404);
    expect((await first.request.post('/api/reservations', { data: fields, headers: { Origin: 'https://example.test' } })).status()).toBe(403);
  } finally {
    await first.close();
    await second.close();
  }
});

test('both editor modes are available and a demo publish stays private', async ({ page, request }) => {
  await page.goto('/login/?next=/staff/editor/');
  await page.getByRole('button', { name: 'Open demo dashboard' }).click();
  await expect(page).toHaveURL(/\/staff\/editor\//);
  await expect(page.getByText(/^quick appearance$/i).first()).toBeVisible();
  await expect(page.getByText(/^theme builder$/i).first()).toBeVisible();

  const owner = page.context().request;
  const load = await owner.get('/api/editor/draft');
  expect(load.ok()).toBeTruthy();
  const draft = await load.json();
  const hero = draft.content.sections.find((section: { id: string }) => section.id === 'hero');
  const original = hero.title;
  const editedTitle = `Sablefern private preview ${randomUUID().slice(0, 8)}`;
  hero.title = editedTitle;
  const save = await owner.put('/api/editor/draft', { data: { content: draft.content, version: draft.version } });
  expect(save.ok()).toBeTruthy();
  const saved = await save.json();
  expect(await save.json()).toMatchObject({ role: 'demo' });
  await page.goto('/preview/?page=home');
  await expect(page.getByRole('heading', { name: editedTitle, exact: true })).toBeVisible();
  const publish = await owner.post('/api/editor/publish', { data: { version: saved.version } });
  expect(await publish.json()).toMatchObject({ status: 'published', publishedVersion: saved.version });
  const anonymously = await request.get('/');
  expect(await anonymously.text()).not.toContain(editedTitle);
  const restore = await owner.post('/api/editor/publish', { data: { version: saved.version, restore: true } });
  const restored = await restore.json();
  expect(restored.content.sections.find((section: { id: string }) => section.id === 'hero').title).toBe(original);
});
