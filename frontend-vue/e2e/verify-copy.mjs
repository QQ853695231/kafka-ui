import { chromium } from 'playwright-core';
const BASE = 'http://localhost:3001';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.addInitScript(() => localStorage.setItem('vueui.locale', 'en'));
// create a source topic via UI
const SRC = `vue-e2e-cpsrc-${Date.now() % 100000}`;
const DST = `vue-e2e-cpdst-${Date.now() % 100000}`;
await page.goto(`${BASE}/clusters/test-kafka/all-topics/create-new-topic`, { waitUntil: 'domcontentloaded' });
await page.fill('input[placeholder="Topic name"]', SRC);
await page.getByRole('button', { name: 'Create topic' }).click();
await page.waitForURL(`**/all-topics/${SRC}`, { timeout: 15000 });
// copy via list link
await page.goto(`${BASE}/clusters/test-kafka/all-topics`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);
const row = page.locator('.el-table__row', { hasText: SRC }).first();
await row.locator('.topic-copy-link').click();
await page.waitForURL('**/all-topics/copy*', { timeout: 10000 });
await page.waitForTimeout(1500);
const heading = await page.locator('h2').first().innerText();
const nameVal = await page.locator('input[placeholder="Topic name"]').inputValue();
console.log('heading:', heading, '| prefilled name:', nameVal);
await page.fill('input[placeholder="Topic name"]', DST);
await page.getByRole('button', { name: 'Create copy' }).click();
await page.waitForURL(`**/all-topics/${DST}`, { timeout: 15000 });
console.log('copy created:', DST);
// cleanup
await fetch(`${BASE}/api/clusters/test-kafka/topics/${SRC}`, { method: 'DELETE' });
await fetch(`${BASE}/api/clusters/test-kafka/topics/${DST}`, { method: 'DELETE' });
await browser.close();
console.log('COPY-FLOW: PASS');
