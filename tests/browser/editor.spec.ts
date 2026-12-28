import { expect, test } from '@playwright/test';

test('the editor previews changes, supports keyboard reordering and protects newer drafts', async ({ page }) => {
  test.setTimeout(120_000);
  const owner = page.context().request;
  const signIn = await owner.post('/api/session', { data: { mode: 'demo' } });
  expect(signIn.ok()).toBeTruthy();
  await page.goto('/staff/editor/');
  const preview = page.frameLocator('iframe[title="Sablefern House draft"]');
  const status = page.locator('.save-state');
  const saved = () => expect(status).toHaveText('Draft saved', { timeout: 20_000 });
  const button = (name: string) => page.getByRole('button', { name, exact: true });

  await button('Clay').click();
  await saved();
  await expect(preview.locator('.venue')).toHaveAttribute('data-font', 'literary', { timeout: 20_000 });
  await button('Theme builder').click();
  const heading = page.getByRole('textbox', { name: 'Heading', exact: true });
  await heading.fill('Sunrise at Sablefern House');
  await saved();
  await expect(preview.getByRole('heading', { level: 1 })).toHaveText('Sunrise at Sablefern House', { timeout: 20_000 });

  const rows = page.locator('.section-row');
  const moved = await rows.nth(2).getAttribute('aria-label');
  const moveUp = button(`Move ${moved} up`);
  await moveUp.focus();
  await page.keyboard.press('Enter');
  await expect(rows.nth(1)).toHaveAttribute('aria-label', moved!);
  await expect(moveUp).toBeFocused();
  await saved();
  await button('Mobile preview').click();
  await expect(page.locator('iframe')).toHaveCSS('width', '390px');
  await page.setViewportSize({ width: 390, height: 844 });
  await button('Preview site').click();
  await expect(preview.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });
  await button('Edit site').click();

  // Another tab saves a new draft before this editor's next autosave.
  const snapshot = await (await owner.get('/api/editor/draft')).json();
  snapshot.content.sections[0].title = 'An edit from another tab';
  const change = await owner.put('/api/editor/draft', { data: { version: snapshot.version, content: snapshot.content } });
  expect(change.ok()).toBeTruthy();
  await heading.fill('My unsaved changes');
  await expect(page.getByRole('alert')).toContainText('A newer draft', { timeout: 20_000 });
  await expect(heading).toHaveValue('My unsaved changes');
  await button('Load latest and discard my edits').click();
  await expect(heading).toHaveValue('An edit from another tab', { timeout: 20_000 });
});
