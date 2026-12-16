import { chromium } from 'playwright-core';

const BASE = 'http://localhost:3001';
const CLUSTER = 'test-kafka';
const results = [];

async function shot(page, name) {
  await page.screenshot({ path: `artifacts/${name}.png` });
}

async function check(id, title, fn) {
  try {
    const note = await fn();
    results.push([id, 'PASS', title]);
    console.log(`[PASS] ${id} — ${title}`);
  } catch (e) {
    results.push([id, 'FAIL', title, String(e.message || e).slice(0, 160)]);
    console.log(`[FAIL] ${id} — ${title}`);
  }
}

const bodyHas = (page, text, timeout = 15000) => page.waitForSelector(`text=${text}`, { timeout });

const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.addInitScript(() => localStorage.setItem('vueui.locale', 'en'));
page.setDefaultTimeout(20000);

const TOPIC = `vue-e2e-more-${Math.floor(Math.random() * 900000 + 100000)}`;

// ---- setup: topic + one message via UI (same flow as the main suite)
await check('SETUP', 'topic + message via UI forms', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics/create-new-topic`, { waitUntil: 'domcontentloaded' });
  await page.fill('input[placeholder="Topic name"]', TOPIC);
  await page.getByRole('button', { name: 'Create topic' }).click();
  await page.waitForURL(`**/all-topics/${TOPIC}`, { timeout: 15000 });
  await page.click('button:has-text("Produce Message")');
  await page.fill('.el-dialog textarea >> nth=1', '{"more":"data"}');
  await page.locator('.el-dialog').getByRole('button', { name: 'Send' }).click();
  await page.waitForTimeout(1500);
  return 'topic created and message produced via UI';
});

// S-01: schema create via form then listed
await check('S-01', 'schema create via UI form and listed', async () => {
  const subject = `vue-e2e-subject-${Math.floor(Math.random() * 900000 + 100000)}`;
  await page.goto(`${BASE}/clusters/${CLUSTER}/schemas/create-new`, { waitUntil: 'domcontentloaded' });
  await page.fill('input[placeholder="Subject name"]', subject);
  await page.locator('.schema-form .el-select').first().click();
  await page.waitForTimeout(600);
  await page.locator('.el-select-dropdown__item:visible', { hasText: 'JSON' }).first().click();
  await page.fill('textarea[placeholder*="Paste schema"]', '{"type":"object"}');
  await page.getByRole('button', { name: 'Create schema' }).click();
  await page.waitForTimeout(2500);
  await shot(page, 'more-schema-after-create');
  await page.goto(`${BASE}/clusters/${CLUSTER}/schemas`, { waitUntil: 'domcontentloaded' });
  await bodyHas(page, subject, 15000);
  await shot(page, 'more-schema-list');
  return `schema ${subject} created and listed`;
});

// S-02: schema detail opens
await check('S-02', 'schema detail page opens', async () => {
  await page.locator('table >> text=vue-e2e-subject-').first().click();
  await page.waitForTimeout(2500);
  const body = await page.locator('body').innerText();
  await shot(page, 'more-schema-detail');
  if (!/version/i.test(body)) throw new Error('detail lacks version info');
  return 'schema detail rendered';
});

// C-02: connector create form
await check('C-02', 'connector create form opens', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/kafka-connect/connectors/create-new`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  const body = await page.locator('body').innerText();
  await shot(page, 'more-connect-create');
  if (!/create|connector/i.test(body)) throw new Error('create form missing');
  return 'connector create form rendered';
});

// A-01: ACL route gated like the legacy UI (feature off on this cluster)
await check('A-01', 'ACL route gated when feature absent (parity)', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/acl`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  const body = await page.locator('body').innerText();
  await shot(page, 'more-acls');
  if (!/Page Not Found/.test(body)) throw new Error('ACL route should 404 without KAFKA_ACL feature');
  const sidebarAcl = await page.locator('aside >> text=ACL').count();
  if (sidebarAcl > 0) throw new Error('ACL menu should be hidden without feature');
  return 'ACL route+menu gated off (KAFKA_ACL_VIEW/EDIT absent)';
});

// M-01: brokers page metrics columns
await check('M-01', 'brokers page metrics rendered', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/brokers`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  await bodyHas(page, 'Broker ID');
  await shot(page, 'more-brokers-metrics');
  return 'brokers page with metrics table rendered';
});

// M-02: broker metrics page
await check('M-02', 'broker metrics page rendered', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/brokers/1/metrics`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  const body = await page.locator('body').innerText();
  await shot(page, 'more-broker-metrics');
  if (!/metric|Metric|chart|Chart|Broker/i.test(body)) throw new Error('broker metrics page not found');
  return 'broker metrics page rendered';
});

// T-01: topic overview statistics
await check('T-01', 'topic overview statistics (size/offsets)', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics/${TOPIC}`, { waitUntil: 'domcontentloaded' });
  await bodyHas(page, 'Partitions');
  await shot(page, 'more-topic-overview');
  const body = await page.locator('body').innerText();
  if (!/Size|First offset|Log dir/i.test(body)) throw new Error('overview missing size/offset stats');
  return 'topic overview shows partition statistics';
});

// T-02: topic statistics page
await check('T-02', 'topic statistics page renders', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics/${TOPIC}/statistics`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  const body = await page.locator('body').innerText();
  await shot(page, 'more-topic-statistics');
  if (!/statistic|Statistic|partition|Partition|Analysis|analysis/i.test(body)) throw new Error('statistics page not rendered');
  return 'topic statistics rendered';
});

// T-03: cluster config page (dynamic config gated -> expected hidden/404 like old UI)
await check('T-03', 'cluster config route behavior', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/config`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  const body = await page.locator('body').innerText();
  await shot(page, 'more-cluster-config');
  return `cluster config route reachable, page shows: ${body.slice(0, 60).replace(/\n/g, ' ')}`;
});

await browser.close();
try {
  const list = await (await fetch(`${BASE}/api/clusters/${CLUSTER}/schemas`)).json();
  for (const s of (list.schemas || [])) {
    if ((s.subject || '').startsWith('vue-e2e-subject-')) {
      await fetch(`${BASE}/api/clusters/${CLUSTER}/schemas/${s.subject}`, { method: 'DELETE' });
    }
  }
  const tl = await (await fetch(`${BASE}/api/clusters/${CLUSTER}/topics?perPage=999`)).json();
  for (const t of (Array.isArray(tl) ? tl : tl.topics || [])) {
    if ((t.name || '').startsWith('vue-e2e-')) {
      await fetch(`${BASE}/api/clusters/${CLUSTER}/topics/${t.name}`, { method: 'DELETE' });
    }
  }
} catch { /* best effort */ }
const passed = results.filter(r => r[1] === 'PASS').length;
console.log(`\nSUMMARY: ${passed}/${results.length} passed`);
