import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('response', r => { if (r.url().includes('/api/config')) console.log('RESP', r.status(), r.request().method()); });
const NAME = `vue-e2e-cluster-${Date.now() % 100000}`;
// create
await page.goto('http://localhost:3001/clusters/create-new-cluster', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2200);
await page.locator('.el-form-item:has(label:text("Cluster name")) input').first().fill(NAME);
await page.fill('.el-form input[placeholder="Host"]', '192.168.31.175');
await page.fill('.el-form input[placeholder="Port"]', '9092');
await page.getByRole('button', { name: 'Add cluster' }).click();
await page.waitForTimeout(6000);
console.log('created:', (await page.locator('body').innerText()).includes(NAME) ? 'listed' : 'NOT listed');
// delete
await page.locator('.el-table__row', { hasText: NAME }).getByRole('button', { name: 'Delete' }).click();
await page.waitForTimeout(1500);
const boxVisible = await page.locator('.el-message-box:visible').count();
console.log('box visible:', boxVisible);
await page.locator('.el-message-box button:has-text("OK")').click();
await page.waitForTimeout(6000);
for (let i = 0; i < 4; i++) {
  await page.waitForTimeout(2000);
  await page.goto('http://localhost:3001/clusters', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  if (!(await page.locator('body').innerText()).includes(NAME)) { console.log('DELETED after', (i+1)*2, 's'); break; }
  if (i === 3) console.log('STILL THERE');
}
console.log('NAME=', NAME);
await browser.close();
