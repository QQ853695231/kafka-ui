import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const topic = process.argv[2];
await page.goto(`http://localhost:3001/clusters/test-kafka/all-topics/${topic}/messages?mode=EARLIEST`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
const sels = await page.locator('.el-select').count();
console.log('selects:', sels);
for (let i = 0; i < sels; i++) {
  const txt = await page.locator('.el-select').nth(i).innerText().catch(() => '');
  console.log(`select[${i}]:`, txt.trim().slice(0, 40));
}
const cel = await page.locator('input[placeholder*="CEL"]').count();
const celTa = await page.locator('textarea[placeholder*="CEL"]').count();
console.log('cel input:', cel, 'cel textarea:', celTa);
// open partitions select (index 1) and dump options
await page.locator('.el-select').nth(1).click();
await page.waitForTimeout(800);
const opts = await page.locator('.el-select-dropdown__item:visible').allInnerTexts();
console.log('partitions opts:', JSON.stringify(opts.slice(0, 8)));
await browser.close();
