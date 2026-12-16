// Deployed screenshots of the swapped 18086 instance — Chinese UI.
import { chromium } from 'playwright-core';
const BASE = 'http://192.168.31.175:18086';
const OUT = 'e2e/artifacts';
import fs from 'node:fs';

const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.addInitScript(() => localStorage.removeItem('vueui.locale'));

// login flow: auth container is 18085; the 18086 one — check if auth redirects
await page.goto(`${BASE}/new-ui/clusters/test-kafka/all-topics`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
console.log('url after goto:', page.url());
if (page.url().includes('login')) {
  await page.fill('input[name="username"]', 'user01');
  await page.fill('input[name="password"]', process.env.LDAP_PW || '');
  await page.getByRole('button').click();
  await page.waitForTimeout(2500);
}
await page.goto(`${BASE}/new-ui/clusters/test-kafka/all-topics`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.topics-header', { timeout: 20000 });
await page.waitForTimeout(1500);
fs.mkdirSync(OUT, { recursive: true });
await page.screenshot({ path: `${OUT}/i18n-deployed-topics.png` });
const body = await page.locator('body').innerText();
console.log('deployed zh 主题:', body.includes('主题'), '| 创建主题:', body.includes('创建主题'), '| 副本因子:', body.includes('副本因子'));

// brokers page
await page.goto(`${BASE}/new-ui/clusters/test-kafka/brokers`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.el-table', { timeout: 20000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/i18n-deployed-brokers.png` });
const b2 = await page.locator('body').innerText();
console.log('deployed brokers 生产速率:', b2.includes('生产速率'), '| broker rows:', await page.locator('.el-table__row').count());

// language switch on deployed instance
await page.locator('.app-header__lang').click();
await page.waitForTimeout(400);
await page.getByText('English', { exact: true }).click();
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/i18n-deployed-brokers-en.png` });
const b3 = await page.locator('body').innerText();
console.log('deployed EN Production rate:', b3.includes('Production rate'));
await browser.close();
console.log('screenshots done');
