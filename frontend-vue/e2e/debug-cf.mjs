import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('response', async r => {
  if (r.url().includes('/api/config')) {
    console.log('RESP', r.status(), r.request().method(), r.url().slice(-50));
  }
});
const NAME = `vue-e2e-cluster-${Date.now() % 100000}`;
await page.goto('http://localhost:3001/clusters/create-new-cluster', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2200);
await page.fill('.el-form input[placeholder*="Cluster name" i], .el-form input[placeholder="Name"], .el-form-item:has-text("Cluster name") input', NAME).catch(async () => {
  await page.locator('.el-form-item:has(label:text("Cluster name")) input').first().fill(NAME);
});
await page.fill('.el-form input[placeholder="Host"]', '192.168.31.175');
await page.fill('.el-form input[placeholder="Port"]', '9092');
await page.getByRole('button', { name: 'Add cluster' }).click();
for (let i = 1; i <= 6; i++) {
  await page.waitForTimeout(1000);
  const toasts = await page.locator('.el-message').allInnerTexts();
  if (toasts.length) console.log(`toast@${i}s:`, toasts.join('|').slice(0, 150));
}
console.log('URL:', page.url());
await page.goto('http://localhost:3001/clusters');
await page.waitForTimeout(3500);
console.log('dashboard has cluster:', (await page.locator('body').innerText()).includes(NAME));
console.log('NAME=', NAME);
await browser.close();
