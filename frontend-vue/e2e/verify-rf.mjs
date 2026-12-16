// Task C: topic replication factor editor e2e.
// Creates an RF=1 topic via API, raises RF to 2 through the UI (preview + double
// confirm), then asserts via API that every partition's replicas span 2 brokers.
import { chromium } from 'playwright-core';

const BASE = process.env.VERIFY_BASE || 'http://localhost:3001';
const UI = process.env.VERIFY_UI_BASE || BASE;
const API_RAW = process.env.VERIFY_API || 'http://localhost:8080';
const results = [];

async function waitFor(fn, timeout = 15000, interval = 300) {
  const start = Date.now();
  let lastErr;
  while (Date.now() - start < timeout) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) {
      lastErr = e;
    }
    await new Promise((r) => setTimeout(r, interval));
  }
  throw lastErr || new Error('waitFor timeout');
}

async function check(id, name, fn) {
  const entry = { id, name, status: 'PASS', note: '' };
  try {
    const note = await fn();
    if (note) entry.note = String(note);
  } catch (e) {
    entry.status = 'FAIL';
    entry.note = e instanceof Error ? e.message.slice(0, 300) : String(e);
  }
  console.log(`[${entry.status}] ${id} — ${entry.note}`);
  results.push(entry);
}

// Node fetch can flake on `localhost` (IPv6 resolution); pin IPv4.
const API = API_RAW.replace('localhost', '127.0.0.1');

const run = async () => {
  const TOPIC = `vue-e2e-rf-${Date.now() % 1000000}`;
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.addInitScript(() => localStorage.setItem('vueui.locale', 'en'));

  await check('RF-0', `setup: create ${TOPIC} with RF=1 via API`, async () => {
    const resp = await fetch(`${API}/api/clusters/test-kafka/topics`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: TOPIC, partitions: 2, replicationFactor: 1 }),
    });
    if (!resp.ok) throw new Error(`create failed: ${resp.status} ${await resp.text()}`);
    return 'created';
  });

  await check('RF-1', 'edit page shows RF editor with increase-only notice', async () => {
    await page.goto(`${UI}/clusters/test-kafka/all-topics/${TOPIC}/edit`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Edit settings' }).click();
    await page
      .locator('.el-form-item', { hasText: 'Replication factor' })
      .locator('input')
      .waitFor({ state: 'visible', timeout: 15000 });
    const rfLabel = await page.locator('.el-form-item', { hasText: 'Replication factor' }).count();
    if (rfLabel < 1) throw new Error('RF form item missing');
    const notice = await page.locator('.rf-increase-only').innerText();
    if (!/can only be increased/i.test(notice)) throw new Error(`notice wrong: ${notice}`);
    return 'editor + notice rendered';
  });

  await check('RF-2', 'RF input cannot go below current (min=current)', async () => {
    const input = page.locator('.el-form-item', { hasText: 'Replication factor' }).locator('input');
    const before = await input.inputValue();
    await input.fill('0');
    await input.blur();
    await page.waitForTimeout(300);
    const after = await input.inputValue();
    if (Number(after) < 1) throw new Error(`accepted ${after}`);
    if (Number(after) !== Number(before) && Number(after) !== 1) {
      throw new Error(`unexpected value ${after}`);
    }
    return 'min enforced';
  });

  await check('RF-3', 'raising RF shows per-partition assignment preview', async () => {
    const input = page.locator('.el-form-item', { hasText: 'Replication factor' }).locator('input');
    await input.fill('2');
    const rows = await waitFor(async () => {
      const n = await page.locator('.rf-preview .el-table__row').count();
      return n >= 2 ? n : 0;
    });
    await page.locator('.rf-apply').waitFor({ state: 'visible', timeout: 10000 });
    const preview = await page.locator('.rf-preview').innerText();
    if (!/Current replicas/i.test(preview) || !/New replicas/i.test(preview)) {
      throw new Error('preview columns missing');
    }
    return `preview for ${rows} partitions`;
  });

  await check('RF-4', 'double confirm: summary + topic-name prompt submits change', async () => {
    await page.locator('.rf-apply').click();
    await page.locator('.el-message-box:visible').waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(300);
    const box1 = page.locator('.el-message-box', { hasText: /from 1 to 2/i });
    const text1 = await box1.innerText();
    if (!/from 1 to 2/i.test(text1)) throw new Error(`confirm1 text: ${text1}`);
    await box1.getByRole('button', { name: 'OK' }).click();
    const box2 = page.locator('.el-message-box', { hasText: 'Type the topic name' });
    await box2.waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(400);
    const text2 = await box2.innerText();
    if (!TOPIC.split('-')[1] || !text2.includes(TOPIC)) throw new Error(`confirm2 text: ${text2}`);
    await box2.locator('input').fill(TOPIC);
    await box2.getByRole('button', { name: 'OK' }).click();
    const submitted = await waitFor(async () => {
      const toasts = await page.locator('.el-message').allInnerTexts().catch(() => []);
      return toasts.some((t) => /submitted/i.test(t)) ? 'ok' : null;
    }, 15000);
    if (!submitted) throw new Error('no success toast');
    return 'submitted via double confirm';
  });

  await check('RF-5', 'API: replication factor is now 2', async () => {
    const resp = await fetch(`${API}/api/clusters/test-kafka/topics/${TOPIC}`);
    const topic = await resp.json();
    if (topic.replicationFactor !== 2) {
      throw new Error(`replicationFactor=${topic.replicationFactor}`);
    }
    return `RF=${topic.replicationFactor}`;
  });

  await check('RF-6', 'API: every partition has replicas on 2 distinct brokers', async () => {
    const resp = await fetch(`${API}/api/clusters/test-kafka/topics/${TOPIC}`);
    const topic = await resp.json();
    const parts = topic.partitions || [];
    if (parts.length < 2) throw new Error(`partitions: ${parts.length}`);
    for (const p of parts) {
      const brokers = (p.replicas || []).map((r) => r.broker);
      const distinct = new Set(brokers);
      if (distinct.size !== 2) {
        throw new Error(`partition ${p.partition}: replicas on ${JSON.stringify(brokers)}`);
      }
    }
    return `all ${parts.length} partitions span 2 brokers`;
  });

  await check('RF-8', 'zh-CN labels render on the RF editor', async () => {
    const page2 = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    await page2.addInitScript(() => localStorage.setItem('vueui.locale', 'zh-CN'));
    await page2.goto(`${UI}/clusters/test-kafka/all-topics/${TOPIC}/edit`, { waitUntil: 'domcontentloaded' });
    await page2.getByRole('button', { name: '编辑设置' }).click();
    await page2
      .locator('.el-form-item', { hasText: '副本因子' })
      .locator('input')
      .waitFor({ state: 'visible', timeout: 15000 });
    const body = await page2.locator('body').innerText();
    const ok = body.includes('副本因子') && body.includes('只增不减');
    await page2.close();
    if (!ok) throw new Error('zh labels missing on RF editor');
    return '副本因子 + 只增不减提示 rendered';
  });

  await check('RF-7', 'cleanup topic', async () => {
    const resp = await fetch(`${API}/api/clusters/test-kafka/topics/${TOPIC}`, { method: 'DELETE' });
    if (!resp.ok && resp.status !== 404 && resp.status !== 500) throw new Error(`delete: ${resp.status}`);
    return 'deleted';
  });

  await browser.close();
  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nrf: ${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
};

run().catch((e) => {
  console.error('fatal', e);
  process.exit(1);
});
