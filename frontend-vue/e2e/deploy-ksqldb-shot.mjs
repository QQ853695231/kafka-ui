// Deployed: sidebar KSQL DB click (zh, dark theme like Devil's report) + default size shot.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const UI = 'http://192.168.31.175:18086/new-ui';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.addInitScript(() => {
  localStorage.removeItem('vueui.component-size'); // fresh default
  localStorage.setItem('vueui.locale', 'zh-CN');
  localStorage.setItem('vueui.theme-mode', 'dark'); // match Devil's environment
});

await page.goto(`${UI}/clusters/test-kafka/all-topics`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.topics-header', { timeout: 20000 });
await page.waitForTimeout(1800);
const sizeLabel = (await page.locator('.app-header__lang--size').innerText()).trim();
console.log('default size label:', sizeLabel, '| stored:', await page.evaluate(() => localStorage.getItem('vueui.component-size')));

// click sidebar KSQL DB
await page.locator('.nav-item', { hasText: 'KSQL DB' }).click();
await page.waitForURL('**/ksqldb/query', { timeout: 15000 });
await page.locator('textarea').waitFor({ state: 'visible', timeout: 10000 });
await page.waitForTimeout(800);
const body = await page.locator('body').innerText();
console.log('landed:', page.url().replace('http://192.168.31.175:18086/new-ui', ''));
console.log('KSQL 语句:', body.includes('KSQL 语句'), '| 执行:', body.includes('执行'), '| 404:', body.includes('页面不存在'));
fs.mkdirSync('e2e/artifacts', { recursive: true });
await page.screenshot({ path: 'e2e/artifacts/ksqldb-deployed-click.png' });
await browser.close();
console.log('done');
