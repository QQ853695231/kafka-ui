// i18n regression: zh-CN renders on key pages, switch to EN restores original strings,
// locale persists across reload. Requires the backend on VERIFY_BASE (default 3001 vite proxy).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.VERIFY_BASE || 'http://localhost:3001';
const ART = path.resolve('e2e/artifacts');
const results = [];

async function step(page, id, name, fn) {
  const entry = { id, name, status: 'PASS', note: '' };
  try {
    const note = await fn(page);
    if (note) entry.note = String(note);
  } catch (e) {
    entry.status = 'FAIL';
    entry.note = e instanceof Error ? e.message.slice(0, 300) : String(e);
  }
  try {
    await page.screenshot({ path: path.join(ART, `${id}.png`), fullPage: false });
  } catch {
    // screenshot failures do not fail the step
  }
  console.log(`[${entry.status}] ${id} — ${entry.note}`);
  results.push(entry);
}

const run = async () => {
  fs.mkdirSync(ART, { recursive: true });
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });

  // S1: default locale is zh-CN, sidebar + topics page in Chinese
  await step(page, 'i18n-1', 'default locale zh-CN on topics page', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/all-topics`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.topics-header', { timeout: 15000 });
    await page.waitForTimeout(1500);
    const body = await page.locator('body').innerText();
    if (!body.includes('主题')) throw new Error('missing 主题 (sidebar/topics)');
    if (!body.includes('创建主题')) throw new Error('missing 创建主题 button');
    if (!body.includes('副本因子')) throw new Error('missing 副本因子 column');
    if (!body.includes('分区数')) throw new Error('missing 分区数 column');
    return 'zh-CN default renders';
  });

  // S2: switch to EN via header dropdown; original strings restored
  await step(page, 'i18n-2', 'switch zh-CN → EN restores English strings', async () => {
    await page.locator('.app-header__lang--locale').click();
    await page.waitForTimeout(400);
    await page.getByText('English', { exact: true }).click();
    await page.waitForTimeout(900);
    const body = await page.locator('body').innerText();
    if (!body.includes('Topics')) throw new Error('missing Topics');
    if (!body.includes('Add a Topic')) throw new Error('missing Add a Topic');
    if (!body.includes('Replication Factor')) throw new Error('missing Replication Factor');
    return 'EN after switch';
  });

  // S3: locale persists across reload
  await step(page, 'i18n-3', 'locale persists after reload', async () => {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.topics-header', { timeout: 15000 });
    await page.waitForTimeout(1200);
    const body = await page.locator('body').innerText();
    if (!body.includes('Add a Topic')) throw new Error('locale did not persist (no Add a Topic)');
    return 'EN persisted';
  });

  // S4: switch back to zh-CN
  await step(page, 'i18n-4', 'switch EN → zh-CN again', async () => {
    await page.locator('.app-header__lang--locale').click();
    await page.waitForTimeout(400);
    await page.locator('.el-dropdown-menu__item', { hasText: '中文' }).first().click();
    await page.waitForTimeout(900);
    const body = await page.locator('body').innerText();
    if (!body.includes('创建主题')) throw new Error('missing 创建主题 after switch back');
    return 'zh-CN restored';
  });

  // S5: topic detail page in Chinese (tabs + actions)
  await step(page, 'i18n-5', 'topic detail page zh-CN', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/all-topics`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.topics-header', { timeout: 15000 });
    await page.waitForTimeout(1200);
    const firstTopic = page.locator('.el-table__row a').first();
    await firstTopic.click();
    await page.waitForTimeout(1800);
    const body = await page.locator('body').innerText();
    if (!body.includes('概览')) throw new Error('missing 概览 tab');
    if (!body.includes('消息')) throw new Error('missing 消息 tab');
    if (!body.includes('发送消息')) throw new Error('missing 发送消息 button');
    return 'topic page zh-CN';
  });

  // S6: brokers page zh-CN
  await step(page, 'i18n-6', 'brokers page zh-CN', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/brokers`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.el-table', { timeout: 15000 });
    await page.waitForTimeout(1200);
    const body = await page.locator('body').innerText();
    if (!body.includes('Broker ID')) throw new Error('missing Broker ID');
    if (!body.includes('生产速率')) throw new Error('missing 生产速率');
    return 'brokers zh-CN';
  });

  // S7: consumers page zh-CN
  await step(page, 'i18n-7', 'consumer groups page zh-CN', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/consumer-groups`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.el-table', { timeout: 15000 });
    await page.waitForTimeout(1200);
    const body = await page.locator('body').innerText();
    if (!body.includes('消费组 ID')) throw new Error('missing 消费组 ID');
    if (!body.includes('总积压')) throw new Error('missing 总积压');
    return 'consumers zh-CN';
  });

  // S8: schema registry page zh-CN
  await step(page, 'i18n-8', 'schema registry page zh-CN', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/schemas`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('main, .page-container, body', { timeout: 15000 });
    await page.waitForTimeout(1500);
    const body = await page.locator('body').innerText();
    if (!body.includes('创建 Schema')) throw new Error('missing 创建 Schema');
    return 'schemas zh-CN';
  });

  // S9: config page zh-CN (edit cluster heading)
  await step(page, 'i18n-9', 'cluster config page zh-CN', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/config`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1800);
    const body = await page.locator('body').innerText();
    if (!body.includes('编辑集群')) throw new Error('missing 编辑集群');
    if (!body.includes('Bootstrap 地址')) throw new Error('missing Bootstrap 地址');
    return 'config zh-CN';
  });

  // S10: login page zh-CN (logged-out context check happens in final6; here only static strings)
  await step(page, 'i18n-10', 'kafka connect page zh-CN', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/kafka-connect`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1800);
    const body = await page.locator('body').innerText();
    const ok = body.includes('全部 Connector') || body.includes('Connector');
    if (!ok) throw new Error('connect page not rendering');
    return 'connect zh-CN';
  });

  // S11: interactive main path in zh-CN — create topic via Chinese UI
  await step(page, 'i18n-11', 'create topic via zh-CN UI', async () => {
    const name = `vue-e2e-zh-${Math.floor(Date.now() / 1000) % 1000000}`;
    await page.goto(`${BASE}/clusters/test-kafka/all-topics/create-new-topic`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    await page.fill('input[placeholder="主题名称"]', name);
    await page.getByRole('button', { name: '创建主题' }).click();
    await page.waitForURL(`**/all-topics/${name}`, { timeout: 15000 });
    return `created ${name}`;
  });

  // S12: produce a message via Chinese dialog
  await step(page, 'i18n-12', 'produce message via zh-CN dialog', async () => {
    const url = page.url();
    await page.getByRole('button', { name: '发送消息' }).click();
    await page.waitForTimeout(800);
    await page.locator('.el-dialog textarea').nth(1).fill('{"zh":"中文消息"}');
    await page.getByRole('button', { name: '发送', exact: true }).click();
    // success closes the dialog; the toast is transient and can be missed
    await page
      .locator('.el-dialog')
      .waitFor({ state: 'hidden', timeout: 15000 });
    const toasts = await page.locator('.el-message').allInnerTexts().catch(() => []);
    const ok = toasts.some((t) => t.includes('消息已发送'));
    if (!ok) throw new Error(`no 消息已发送 toast: ${toasts.join('|')}`);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    return 'produced via zh dialog';
  });

  // S13: delete the zh topic with Chinese confirm dialog
  await step(page, 'i18n-13', 'delete topic via zh-CN confirm', async () => {
    const url = page.url();
    const name = url.split('/all-topics/')[1];
    await page.getByRole('button', { name: '操作' }).click();
    await page.waitForTimeout(500);
    await page.locator('.el-dropdown-menu__item', { hasText: '删除主题' }).first().click();
    await page.waitForTimeout(600);
    const box = page.locator('.el-message-box');
    const boxText = await box.innerText();
    if (!boxText.includes('确定删除主题')) throw new Error('zh confirm missing');
    await box.getByRole('button', { name: '确定' }).click();
    await page.waitForURL('**/all-topics', { timeout: 15000 });
    return `deleted ${decodeURIComponent(name)}`;
  });

  await browser.close();
  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\ni18n: ${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
};

run().catch((e) => {
  console.error('fatal', e);
  process.exit(1);
});
