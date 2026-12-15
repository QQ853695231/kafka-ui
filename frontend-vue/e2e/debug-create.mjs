import { chromium } from 'playwright-core';

const BASE = 'http://localhost:3001';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('response', async (r) => {
  if (r.url().includes('/api/')) {
    let body = '';
    try { body = (await r.text()).slice(0, 300); } catch {}
    console.log('RESP', r.status(), r.request().method(), r.url().replace(BASE, ''), '|', body);
  }
});
page.on('console', (m) => {
  if (m.type() === 'error') console.log('CONSOLE-ERR', m.text().slice(0, 200));
});

await page.goto(`${BASE}/clusters/test-kafka/all-topics/create-new-topic`, { waitUntil: 'networkidle' });
await page.fill('input[placeholder="Topic name"]', 'vue-dbg-1');
await page.getByRole('button', { name: 'Create topic' }).click();
await page.waitForTimeout(4000);
const toast = await page.locator('.el-message').allTextContents();
console.log('TOASTS:', JSON.stringify(toast));
console.log('URL NOW:', page.url());
await page.screenshot({ path: 'e2e/artifacts/debug-create.png' });
await browser.close();
