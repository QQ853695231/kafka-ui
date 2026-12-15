import { chromium } from 'playwright-core';
const BASE = 'http://localhost:3001';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE-ERR', m.text().slice(0, 250)); });
const topic = 'vue-e2e-347303';
await page.goto(`${BASE}/clusters/test-kafka/all-topics/${topic}`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#tab-messages', { timeout: 8000 });
await page.locator('#tab-messages').click({ force: true });
await page.waitForTimeout(2500);
console.log('URL after click:', page.url());
await browser.close();
