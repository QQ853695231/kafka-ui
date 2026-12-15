import { chromium } from 'playwright-core';

const BASE = 'http://localhost:3001';
const CLUSTER = 'test-kafka';
const results = [];

async function check(id, title, fn) {
  try {
    const note = await fn();
    results.push([id, 'PASS', title]);
    console.log(`[PASS] ${id} — ${title}`);
  } catch (e) {
    results.push([id, 'FAIL', title, String(e.message || e).split('\n')[0].slice(0, 170)]);
    console.log(`[FAIL] ${id} — ${title}`);
  }
}
const shot = (page, n) => page.screenshot({ path: `artifacts/${n}.png` });

const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.setDefaultTimeout(20000);

const TOPIC = `vue-e2e-fin-${Math.floor(Math.random() * 900000 + 100000)}`;

// setup: topic + message + consumer group (via server CLI)
await fetch(`${BASE}/api/clusters/${CLUSTER}/topics`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: TOPIC, partitions: 1, replicationFactor: 1, configs: {} }),
});
await fetch(`${BASE}/api/clusters/${CLUSTER}/messages/${TOPIC}?partition=0&keySerde=StringSerde&valueSerde=StringSerde`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ key: 'k1', content: '{"v":1}', headers: [], partition: 0 }),
});
const { execSync } = await import('node:child_process');
try {
  execSync(
    `ssh -i ~/.ssh/kafka_dev_ed25519 -o StrictHostKeyChecking=no -o ConnectTimeout=10 kafka-dev ` +
      `"docker exec kafka-test kafka-console-consumer.sh --bootstrap-server kafka-test:29092 --topic ${TOPIC} --group vue-e2e-fin-group --from-beginning --max-messages 1 --timeout-ms 20000 >/dev/null 2>&1"`,
    { timeout: 60000, stdio: 'ignore' }
  );
  console.log('group created');
} catch {}

// G-1: delete consumer group via UI
await check('G-1', 'delete consumer group via UI', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/consumer-groups/vue-e2e-fin-group`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  await page.locator('button:has-text("Delete group"), button:has-text("Delete")').first().click();
  await page.waitForTimeout(1200);
  await shot(page, 'fin-cg-delete-confirm');
  await page.click('.el-message-box button:has-text("OK"), .el-message-box button:has-text("Confirm")');
  await page.waitForURL('**/consumer-groups', { timeout: 15000 });
  await page.waitForTimeout(2500);
  const body = await page.locator('body').innerText();
  await shot(page, 'fin-cg-deleted');
  if (body.includes('vue-e2e-fin-group')) throw new Error('group still listed');
  return 'consumer group deleted, redirected to list';
});

// A-1: active producers view on topic overview
await check('A-1', 'topic overview active producers section', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics/${TOPIC}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  const body = await page.locator('body').innerText();
  await shot(page, 'fin-active-producers');
  if (!/Active Producers|active producers/i.test(body)) throw new Error('no active producers section');
  return 'active producers section rendered';
});

await browser.close();
try {
  await fetch(`${BASE}/api/clusters/${CLUSTER}/topics/${TOPIC}`, { method: 'DELETE' });
} catch {}
const passed = results.filter(r => r[1] === 'PASS').length;
console.log(`\nSUMMARY: ${passed}/${results.length} passed`);
