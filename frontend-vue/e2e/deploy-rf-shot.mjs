// Deployed zh-CN screenshot of the RF editor with preview.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const UI = 'http://192.168.31.175:18086/new-ui';
const API = 'http://192.168.31.175:18086';
const TOPIC = `vue-rf-shot-${Date.now() % 100000}`;

const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.addInitScript(() => localStorage.setItem('vueui.locale', 'zh-CN'));

const created = await fetch(`${API}/api/clusters/test-kafka/topics`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: TOPIC, partitions: 3, replicationFactor: 1 }),
});
console.log('create:', created.status);

await page.goto(`${UI}/clusters/test-kafka/all-topics/${TOPIC}/edit`, { waitUntil: 'domcontentloaded' });
await page.getByRole('button', { name: '编辑设置' }).click();
await page.locator('.el-form-item', { hasText: '副本因子' }).locator('input').waitFor({ state: 'visible', timeout: 15000 });
const input = page.locator('.el-form-item', { hasText: '副本因子' }).locator('input');
await input.fill('2');
await page.locator('.rf-preview').waitFor({ state: 'visible', timeout: 10000 });
await page.waitForTimeout(800);
fs.mkdirSync('e2e/artifacts', { recursive: true });
await page.screenshot({ path: 'e2e/artifacts/rf-editor-deployed.png', fullPage: true });
const body = await page.locator('body').innerText();
console.log('zh rf labels:', body.includes('副本因子'), '| 只增不减:', body.includes('只增不减'), '| preview rows:', await page.locator('.rf-preview .el-table__row').count());
await fetch(`${API}/api/clusters/test-kafka/topics/${TOPIC}`, { method: 'DELETE' });
await browser.close();
console.log('done');
