import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('request', r => { if (r.method() === 'PUT' && r.url().includes('/api/config')) {
  const body = r.postData() || '';
  console.log('PUT body has 359986:', body.includes('vue-e2e-cluster-359986'), 'len:', body.length);
}});
page.on('response', r => { if (r.request().method() === 'PUT' && r.url().includes('/api/config')) console.log('PUT status:', r.status()); });
const NAME = 'vue-e2e-cluster-359986';
await page.goto('http://localhost:3001/clusters', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);
await page.locator('.el-table__row', { hasText: NAME }).getByRole('button', { name: 'Delete' }).click();
await page.waitForTimeout(1500);
await page.locator('.el-message-box button:has-text("OK")').click();
await page.waitForTimeout(8000);
await page.goto('http://localhost:3001/clusters', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);
console.log('still listed:', (await page.locator('body').innerText()).includes(NAME));
await browser.close();
