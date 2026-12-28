import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, devices } from '@playwright/test';

const routes = ['/', '/the-house/', '/reservations/'];
const origins = process.argv.slice(2).map((value) => new URL(value).origin);
if (origins.length === 0 || origins.length > 2) {
  throw new Error('Pass the origin of one owned venue or both venues to compare.');
}
const samples = 5;
const output = resolve('.runtime', 'mobile');
const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL });
const results = [];
await mkdir(output, { recursive: true });

try {
  for (const route of routes) {
    for (let run = 0; run < samples; run += 1) {
      for (const origin of origins) {
        const context = await browser.newContext(devices['Pixel 7']);
        try {
          const page = await context.newPage();
          const session = await context.newCDPSession(page);
          await session.send('Network.enable');
          await session.send('Network.setCacheDisabled', { cacheDisabled: true });
          await session.send('Network.emulateNetworkConditions', {
            offline: false, latency: 120, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8,
          });
          await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
          await page.addInitScript(() => {
            window.sablefernLcp = 0;
            new PerformanceObserver((list) => {
              for (const entry of list.getEntries()) window.sablefernLcp = entry.startTime;
            }).observe({ type: 'largest-contentful-paint', buffered: true });
          });
          const response = await page.goto(`${origin}${route}`, { waitUntil: 'load' });
          if (!response?.ok()) throw new Error(`${origin}${route} returned ${response?.status()}.`);
          await page.locator('h1').waitFor();
          await page.waitForFunction(() => window.sablefernLcp > 0);
          await page.evaluate(() => document.fonts.ready);
          const passing = await page.evaluate(() => {
            const nav = performance.getEntriesByType('navigation')[0];
            const scripts = performance.getEntriesByType('resource').filter((entry) => entry.initiatorType === 'script');
            return {
              lcpMs: Math.round(window.sablefernLcp),
              ttfbMs: Math.round(nav.responseStart),
              scriptTransferBytes: scripts.reduce((total, entry) => total + entry.transferSize, 0),
              crossOriginScripts: scripts.filter((entry) => new URL(entry.name).origin !== location.origin).length,
            };
          });
          results.push({ origin, route, run: run + 1, ...passing });
          if (run === 0) {
            const name = `${new URL(origin).hostname}-${route.replaceAll('/', '') || 'home'}`;
            await page.screenshot({ path: resolve(output, `${name}.png`), animations: 'disabled' });
          }
        } finally {
          await context.close();
        }
      }
    }
  }
} finally {
  await browser.close();
  await writeFile(resolve(output, 'samples.json'), JSON.stringify({ routes, samples, results }, null, 2));
}

function median(records, metric) {
  const values = records.map((record) => record[metric]).sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)];
}

console.table(origins.flatMap((origin) => routes.map((route) => {
  const rows = results.filter((row) => row.origin === origin && row.route === route);
  return {
    origin, route, samples: rows.length, lcpMs: median(rows, 'lcpMs'), ttfbMs: median(rows, 'ttfbMs'),
    scriptTransferBytes: median(rows, 'scriptTransferBytes'), crossOriginScripts: Math.max(...rows.map((row) => row.crossOriginScripts)),
  };
})));
