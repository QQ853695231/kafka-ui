import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:3001/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3500);
const cols = await page.locator('.el-table__header th').allInnerTexts();
console.log('columns:', JSON.stringify(cols));
console.log('info:', (await page.evaluate(() => fetch('/api/info').then(r => r.json()).then(j => j.enabledFeatures))));
await browser.close();
