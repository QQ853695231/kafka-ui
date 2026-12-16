// Visual audit: three component sizes across key pages.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = 'http://localhost:3001';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
fs.mkdirSync('e2e/artifacts', { recursive: true });

const sizes = [
  ['large', '大'],
  ['default', '标准'],
  ['small', '紧凑'],
];

for (const [key, label] of sizes) {
  await page.addInitScript((k) => localStorage.setItem('vueui.component-size', k), key);
  // topics
  await page.goto(`${BASE}/clusters/test-kafka/all-topics`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.topics-header', { timeout: 15000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `e2e/artifacts/size-${key}-topics.png` });
  // topic edit form (heavy form page)
  await page.goto(`${BASE}/clusters/test-kafka/all-topics/create-new-topic`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `e2e/artifacts/size-${key}-form.png` });
  console.log(`${key} shots done`);
}
await browser.close();
