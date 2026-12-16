import { chromium } from 'playwright-core';

// API base; VERIFY_UI_BASE lets the suite run against the deployed container
// where the SPA lives under /new-ui (API stays at /api).
const BASE = process.env.VERIFY_BASE || 'http://localhost:3001';
const UI = (process.env.VERIFY_UI_BASE || BASE).replace(/\/$/, '');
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

// Kafka Connect's distributed herder assigns connectors at the next rebalance,
// so list/config/status can lag a create by tens of seconds. Poll until the
// predicate holds instead of asserting on a fixed wait.
async function pollBody(page, predicate, timeoutMs = 120000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const body = await page.locator('body').innerText();
    if (predicate(body)) return body;
    await page.waitForTimeout(2000);
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
    // let the SPA boot, fetch and render before reading again
    await page.waitForTimeout(3000);
  }
  return page.locator('body').innerText();
}

const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.addInitScript(() => localStorage.setItem('vueui.locale', 'en'));
page.setDefaultTimeout(20000);

const NAME = `e2e-mirror-${Math.floor(Math.random() * 900000 + 100000)}`;
const SRC_TOPIC = `vue-e2e-mirror-src`;

// setup: source topic via API (configs as object, no serdes needed)
let created = false;
try {
  const r = await fetch(`${BASE}/api/clusters/${CLUSTER}/topics`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: SRC_TOPIC, partitions: 1, replicationFactor: 1, configs: {} }),
  });
  created = r.status === 200 || r.status === 201;
  console.log('source topic create:', r.status);
} catch (e) {
  console.log('source topic create failed:', String(e).slice(0, 80));
}

// C-1: connect clusters list shows 'connect'
await check('CC-1', 'connect clusters list shows connect entry', async () => {
  await page.goto(`${UI}/clusters/${CLUSTER}/kafka-connect`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.el-table__row', { timeout: 15000 });
  const body = await page.locator('body').innerText();
  await shot(page, 'connect-clusters');
  if (!/connect/.test(body)) throw new Error('connect cluster not listed');
  return 'connect clusters table rendered';
});

// C-2: create real MirrorSource connector via UI form
await check('CC-2', `create real connector ${NAME} via UI`, async () => {
  await page.goto(`${UI}/clusters/${CLUSTER}/kafka-connect/connectors/create-new?connect=connect`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await page.locator('.connector-form .el-select').first().click();
  await page.waitForTimeout(600);
  await page.locator('.el-select-dropdown__item:visible', { hasText: 'MirrorSourceConnector' }).first().click();
  await page.fill('input[placeholder="Connector name"]', NAME);
  const config = JSON.stringify({
    'connector.class': 'org.apache.kafka.connect.mirror.MirrorSourceConnector',
    'tasks.max': '1',
    'source.cluster.bootstrap.servers': 'kafka-test:29092',
    'source.cluster.alias': 'e2e-src',
    'target.cluster.bootstrap.servers': 'kafka-test:29092',
    'target.cluster.alias': 'e2e-dst',
    topics: SRC_TOPIC,
    'replication.factor': '1',
    'sync.topic.acls.enabled': 'false',
    'emit.checkpoints.interval.seconds': '5',
  });
  await page.fill('textarea[placeholder*="connector.class"]', config);
  await page.getByRole('button', { name: 'Validate config' }).click();
  await page.waitForTimeout(4000);
  const tag = await page.locator('.el-tag').allInnerTexts();
  await shot(page, 'connect-validate');
  console.log('  validate tag:', tag.join('|').slice(0, 80));
  const createResponses = [];
  const capture = (r) => {
    if (r.request().method() === 'POST' && r.url().includes('/connectors')) createResponses.push(r.status());
  };
  page.on('response', capture);
  await page.getByRole('button', { name: 'Create connector' }).click();
  await page.waitForURL(`**/connectors/${NAME}/config`, { timeout: 25000 });
  page.off('response', capture);
  await shot(page, 'connect-created');
  if (!createResponses.some((s) => s >= 200 && s < 300)) {
    throw new Error(`create POST did not succeed: ${createResponses.join(',') || 'none'}`);
  }
  return `connector created, landed on details page`;
});

// C-3: connectors list shows it with status
await check('CC-3', 'connectors list shows created connector', async () => {
  await page.goto(`${UI}/clusters/${CLUSTER}/kafka-connect/connectors`, { waitUntil: 'domcontentloaded' });
  const body = await pollBody(page, (b) => b.includes(NAME) && /RUNNING|CREATED|FAILED|UNASSIGNED/i.test(b));
  await shot(page, 'connect-connectors-list');
  if (!body.includes(NAME)) throw new Error('connector not in list');
  if (!/RUNNING|CREATED|FAILED|UNASSIGNED/i.test(body)) throw new Error('no status shown');
  return 'connector row with status rendered';
});

// C-4: connector config tab
await check('CC-4', 'connector config tab renders', async () => {
  await page.goto(`${UI}/clusters/${CLUSTER}/connects/connect/connectors/${NAME}/config`, { waitUntil: 'domcontentloaded' });
  const body = await pollBody(page, (b) => /connector\.class|MirrorSource/i.test(b));
  await shot(page, 'connect-config');
  if (!/connector\.class|MirrorSource/i.test(body)) throw new Error('config rows missing');
  return 'config tab shows key/value rows';
});

// C-5: connector tasks tab
await check('CC-5', 'connector tasks tab renders', async () => {
  await page.goto(`${UI}/clusters/${CLUSTER}/connects/connect/connectors/${NAME}/tasks`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  const body = await page.locator('body').innerText();
  await shot(page, 'connect-tasks');
  if (!/task|Task|RUNNING|UNASSIGNED|state/i.test(body)) throw new Error('tasks view empty');
  return 'tasks tab rendered';
});

// C-6: connector topics tab
await check('CC-6', 'connector topics tab renders', async () => {
  await page.goto(`${UI}/clusters/${CLUSTER}/connects/connect/connectors/${NAME}/topics`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  const body = await page.locator('body').innerText();
  await shot(page, 'connect-topics');
  if (!/topic|Topic/i.test(body)) throw new Error('topics view empty');
  return 'topics tab rendered';
});

// C-7: actions pause/resume
await check('CC-7', 'connector pause + resume actions', async () => {
  await page.goto(`${UI}/clusters/${CLUSTER}/connects/connect/connectors/${NAME}/config`, { waitUntil: 'domcontentloaded' });
  await pollBody(page, (b) => /connector\.class|MirrorSource/i.test(b));
  await page.locator('button:has-text("Pause")').first().click();
  await page.waitForTimeout(2500);
  await shot(page, 'connect-paused');
  await page.locator('button:has-text("Resume")').first().click();
  await page.waitForTimeout(2500);
  const toast = await page.locator('.el-message').allInnerTexts();
  await shot(page, 'connect-resumed');
  if (toast.join(' ').includes('Failed')) throw new Error(`action error: ${toast}`);
  return 'pause/resume actions executed';
});

// C-8: delete connector
await check('CC-8', 'connector delete', async () => {
  await page.goto(`${UI}/clusters/${CLUSTER}/connects/connect/connectors/${NAME}/config`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await page.locator('button:has-text("Delete")').first().click();
  await page.waitForTimeout(1000);
  await shot(page, 'connect-delete-confirm');
  await page.click('.el-message-box button:has-text("OK"), .el-message-box button:has-text("Confirm")');
  await page.waitForTimeout(3000);
  await page.goto(`${UI}/clusters/${CLUSTER}/kafka-connect/connectors`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  const body = await page.locator('body').innerText();
  await shot(page, 'connect-after-delete');
  if (body.includes(NAME)) throw new Error('connector still listed');
  return 'connector deleted';
});

await browser.close();

// cleanup source topic
try {
  await fetch(`${BASE}/api/clusters/${CLUSTER}/topics/${SRC_TOPIC}`, { method: 'DELETE' });
} catch {}
const passed = results.filter(r => r[1] === 'PASS').length;
console.log(`\nSUMMARY: ${passed}/${results.length} passed`);
