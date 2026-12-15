import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:3001/clusters/test-kafka/connects/connect/connectors/e2e-ccdebug-66518/config', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);
console.log('URL:', page.url());
console.log('BODY:', (await page.locator('body').innerText()).slice(0, 220).replace(/\n+/g, ' | '));
await browser.close();
