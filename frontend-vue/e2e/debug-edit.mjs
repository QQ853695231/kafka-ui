import { chromium } from 'playwright-core';
const BASE = 'http://localhost:3001';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('request', (r) => {
  if (r.method() !== 'GET' && r.url().includes('/api/')) console.log('REQ', r.method(), r.url().replace(BASE, ''), r.postData() || '');
});
page.on('response', async (r) => {
  if (r.request().method() !== 'GET' && r.url().includes('/api/')) {
    let b = ''; try { b = (await r.text()).slice(0, 160); } catch {}
    console.log('RESP', r.status(), r.url().replace(BASE, ''), '|', b);
  }
});
await page.goto(`${BASE}/clusters/test-kafka/all-topics/vue-edit-dbg/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1500);
await page.click('button:has-text("Edit settings")');
await page.locator('.el-input-number input').first().fill('2');
await page.click('button:has-text("Apply changes")');
await page.waitForTimeout(1200);
const box = await page.locator('.el-message-box:visible').count();
console.log('CONFIRM OPEN:', box);
if (box) await page.click('.el-message-box button:has-text("OK")');
await page.waitForTimeout(3000);
const toasts = await page.locator('.el-message').allTextContents();
console.log('TOASTS:', JSON.stringify(toasts));
await browser.close();
