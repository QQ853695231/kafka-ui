// Deployed screenshots: size switcher (default large) + Copy text button.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const UI = 'http://192.168.31.175:18086/new-ui';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.addInitScript(() => localStorage.removeItem('vueui.component-size'));

await page.goto(`${UI}/clusters/test-kafka/all-topics`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.topics-header', { timeout: 20000 });
await page.waitForTimeout(1800);
fs.mkdirSync('e2e/artifacts', { recursive: true });
await page.screenshot({ path: 'e2e/artifacts/size-deployed-default.png' });
const sizeBtn = page.locator('.app-header__lang--size');
const label0 = (await sizeBtn.innerText()).trim();
console.log('size label deployed:', label0);
if (label0 !== '标准') throw new Error(`default size label is ${label0}, expected 标准`);
const rowH = (await page.locator('.el-table__row').first().boundingBox())?.height;
console.log('row height at large:', rowH);

// copy button is a text button
const copyBtn = page.locator('.topic-copy-link').first();
const info = await copyBtn.evaluate((el) => ({
  tag: el.tagName,
  isButton: el.className.includes('el-button'),
}));
console.log('copy rendered as:', JSON.stringify(info));

// open the size dropdown for a menu shot
await sizeBtn.click();
await page.waitForTimeout(500);
await page.screenshot({ path: 'e2e/artifacts/size-deployed-menu.png' });
await page.locator('.el-dropdown-menu__item', { hasText: '标准' }).first().click();
await page.waitForTimeout(600);
await page.screenshot({ path: 'e2e/artifacts/size-deployed-default.png' });
const rowH2 = (await page.locator('.el-table__row').first().boundingBox())?.height;
console.log('row height at default:', rowH2, '| stored:', await page.evaluate(() => localStorage.getItem('vueui.component-size')));
await browser.close();
console.log('done');
