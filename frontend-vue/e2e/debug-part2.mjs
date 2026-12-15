import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
// recreate topic quickly via API
const name = `vue-e2e-part-${Math.floor(Math.random()*900000+100000)}`;
let r = await fetch('http://localhost:3001/api/clusters/test-kafka/topics', { method:'POST', headers:{'Content-Type':'application/json'},
  body: JSON.stringify({ name, partitions: 2, replicationFactor: 1, configs: [], cleanupPolicy: 'delete', keySerde: 'StringSerde', valueSerde: 'StringSerde' }) });
console.log('create:', r.status);
for (let i = 0; i < 3; i++) {
  await fetch(`http://localhost:3001/api/clusters/test-kafka/messages/${name}?partition=0&keySerde=StringSerde&valueSerde=StringSerde`, { method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ key: `k${i}`, content: `v${i}`, headers: [], partition: 0 }) });
}
await page.goto(`http://localhost:3001/clusters/test-kafka/all-topics/${name}/messages?mode=EARLIEST`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await page.locator('.el-select').nth(2).click();
await page.waitForTimeout(900);
const opts = await page.locator('.el-select-dropdown__item:visible').allInnerTexts();
console.log('partition options:', JSON.stringify(opts));
// try selecting 0 and fetching
const zero = page.locator('.el-select-dropdown__item:visible', { hasText: /^0$/ });
if (await zero.count()) {
  await zero.first().click();
  await page.click('button:has-text("Fetch")');
  await page.waitForTimeout(2500);
  const parts = await page.locator('.el-table__row td:nth-child(3)').allInnerTexts();
  console.log('rows partition col:', JSON.stringify(parts));
} else {
  console.log('no bare "0" option');
}
await page.screenshot({ path: 'artifacts/debug-part.png' });
await fetch(`http://localhost:3001/api/clusters/test-kafka/topics/${name}`, { method:'DELETE' });
await browser.close();
