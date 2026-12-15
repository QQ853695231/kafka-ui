import { chromium } from 'playwright-core';

const BASE = 'http://localhost:3001';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('request', (r) => {
  if (r.url().includes('/messages') && r.method() === 'POST') {
    console.log('REQ-BODY', r.postData());
  }
});
page.on('response', async (r) => {
  if (r.url().includes('/api/')) {
    let body = '';
    try { body = (await r.text()).slice(0, 260); } catch {}
    console.log('RESP', r.status(), r.request().method(), r.url().replace(BASE, ''), '|', body);
  }
});
page.on('console', (m) => {
  if (m.type() === 'error') console.log('CONSOLE-ERR', m.text().slice(0, 200));
});

await page.goto(`${BASE}/clusters/test-kafka/all-topics/vue-e2e-346762/messages`, { waitUntil: 'domcontentloaded' });
// open produce dialog
await page.getByRole('button', { name: 'Produce Message' }).click();
await page.waitForSelector('.el-dialog', { timeout: 8000 });
await page.locator('.el-dialog textarea').nth(1).fill('{"dbg":"produce"}');
await page.locator('.el-dialog').getByRole('button', { name: 'Send' }).click();
await page.waitForTimeout(5000);
const toasts = await page.locator('.el-message').allTextContents();
console.log('TOASTS:', JSON.stringify(toasts));
const dialogVisible = await page.locator('.el-dialog:visible').count();
console.log('DIALOG STILL VISIBLE:', dialogVisible);
await page.screenshot({ path: 'e2e/artifacts/debug-produce.png' });
await browser.close();
