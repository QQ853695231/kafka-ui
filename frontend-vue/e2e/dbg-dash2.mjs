import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('console', m => { if (m.text().includes('[dash-debug]')) console.log('CONSOLE:', m.text().slice(0, 260)); });
page.on('pageerror', e => console.log('PAGE-ERR:', String(e).slice(0, 200)));
await page.goto('http://localhost:3001/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(4000);
console.log('cols:', JSON.stringify(await page.locator('.el-table__header th').allInnerTexts()));
await browser.close();
