// Probe deployed 18086 page state with full error tolerance.
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => console.log('pageerror:', String(e).slice(0, 160)));
page.on('console', (m) => { if (m.type() === 'error') console.log('console.error:', m.text().slice(0, 160)); });
try {
  const resp = await page.goto('http://192.168.31.175:18086/new-ui/clusters/test-kafka/all-topics', { waitUntil: 'domcontentloaded', timeout: 20000 });
  console.log('status:', resp?.status(), 'url:', page.url());
} catch (e) {
  console.log('goto failed:', String(e).slice(0, 200));
}
await page.waitForTimeout(4000);
try {
  const body = await page.locator('body').innerText({ timeout: 5000 });
  console.log('body len:', body.length);
  console.log('sample:', body.slice(0, 220).replace(/\n/g, ' | '));
} catch (e) {
  console.log('innerText failed:', String(e).slice(0, 120));
  const html = await page.content();
  console.log('html len:', html.length, 'head:', html.slice(0, 300));
}
await browser.close();
