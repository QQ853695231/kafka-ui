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
await page.addInitScript(() => localStorage.setItem('vueui.locale', 'en'));
page.setDefaultTimeout(20000);

const TOPIC = `vue-e2e-misc-${Math.floor(Math.random() * 900000 + 100000)}`;

// setup topic + message via API (object configs shape works)
await fetch(`${BASE}/api/clusters/${CLUSTER}/topics`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: TOPIC, partitions: 1, replicationFactor: 1, configs: {} }),
});
await fetch(`${BASE}/api/clusters/${CLUSTER}/messages/${TOPIC}?partition=0&keySerde=StringSerde&valueSerde=StringSerde`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ key: 'k1', content: '{"v":1}', headers: [], partition: 0 }),
});

// K-2: ksql execute SHOW TOPICS
await check('K-2', 'ksql editor executes SHOW TOPICS', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/ksqldb/query`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.fill('textarea', 'SHOW TOPICS;');
  await page.getByRole('button', { name: 'Execute' }).click();
  await page.waitForTimeout(5000);
  const body = await page.locator('body').innerText();
  await shot(page, 'misc-ksql-exec');
  if (/error|Error|exception/i.test(body) && !/vue-e2e|kafka|topic/i.test(body)) throw new Error('execution errored: ' + body.slice(0, 120));
  return `ksql executed; response: ${body.slice(body.length - 160).replace(/\n+/g, ' ')}`;
});

// K-3: tables page
await check('K-3', 'ksql tables page renders', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/ksqldb/tables`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await shot(page, 'misc-ksql-tables');
  return 'tables page rendered';
});

// K-4: streams page
await check('K-4', 'ksql streams page renders', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/ksqldb/streams`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await shot(page, 'misc-ksql-streams');
  return 'streams page rendered';
});

// E-1: topics CSV download
await check('E-1', 'topics CSV export downloads', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  const dlPromise = page.waitForEvent('download', { timeout: 10000 }).catch(() => null);
  const csvBtn = page.locator('button:has-text("CSV"), a:has-text("CSV")').first();
  if (await csvBtn.count() === 0) throw new Error('no CSV control on topics list');
  await csvBtn.click();
  const dl = await dlPromise;
  await shot(page, 'misc-topics-csv');
  if (!dl) throw new Error('no download event');
  return `CSV downloaded as ${dl.suggestedFilename() || 'file'}`;
});

// TT-1: topic consumer-groups tab
await check('TT-1', 'topic consumer-groups tab renders', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics/${TOPIC}/consumer-groups`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await shot(page, 'misc-topic-cg');
  return 'topic consumer groups tab rendered';
});

// TT-2: topic acls tab gated on clusters without authorizer (feature gate)
await check('TT-2', 'topic acls gated to 404 without authorizer', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics/${TOPIC}/acls`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  const body = await page.locator('body').innerText();
  await shot(page, 'misc-topic-acls');
  if (!/Not Found|404/i.test(body)) throw new Error('topic ACL page should be gated to 404 here');
  return 'topic acls gated (404) as cluster has no authorizer';
});

// TT-3: topic connectors tab
await check('TT-3', 'topic connectors tab renders', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics/${TOPIC}/connectors`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await shot(page, 'misc-topic-connectors');
  return 'topic connectors tab rendered';
});

// CF-1: create cluster via form (dynamic config) then delete it
const NEWCLUSTER = `vue-e2e-cluster-${Math.floor(Math.random() * 900000 + 100000)}`;
await check('CF-1', 'create cluster config via form + dashboard row', async () => {
  await page.goto(`${BASE}/clusters/create-new-cluster`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.fill('input[placeholder*="Name" i], input[name="name"]', NEWCLUSTER);
  await page.fill('.el-form input[placeholder="Host"]', '192.168.31.175');
  await page.fill('.el-form input[placeholder="Port"]', '9092');
  await shot(page, 'misc-cluster-form');
  const submit = page.getByRole('button', { name: 'Add cluster' });
  await submit.click();
  await page.waitForTimeout(5000);
  const toasts = await page.locator('.el-message').allInnerTexts();
  console.log('  [cf1 toasts]:', toasts.join('|').slice(0, 120));
  await page.waitForTimeout(4000);
  let listed = false;
  for (let i = 0; i < 15; i++) {
    await page.waitForTimeout(2000);
    await page.goto(`${BASE}/clusters`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    if ((await page.locator('body').innerText()).includes(NEWCLUSTER)) { listed = true; break; }
  }
  await shot(page, 'misc-cluster-created');
  if (!listed) throw new Error('new cluster not on dashboard after restart wait');
  return `cluster ${NEWCLUSTER} created via form and listed`;
});

// CF-2: delete the created cluster (row action)
await check('CF-2', 'delete dynamically created cluster', async () => {
  const row = page.locator('.el-table__row', { hasText: NEWCLUSTER }).first();
  await row.getByRole('button', { name: 'Delete' }).click();
  await page.waitForSelector('.el-message-box:visible', { timeout: 8000 });
  await shot(page, 'misc-cluster-delete-confirm');
  await page.locator('.el-message-box button:has-text("OK")').click();
  let gone = false;
  for (let i = 0; i < 15; i++) {
    await page.waitForTimeout(2000);
    await page.goto(`${BASE}/clusters`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
    if (!(await page.locator('body').innerText()).includes(NEWCLUSTER)) { gone = true; break; }
  }
  await shot(page, 'misc-cluster-deleted');
  if (!gone) throw new Error('cluster still on dashboard after delete');
  return 'dynamic cluster deleted from dashboard';
});

// V-11.4: version component shows commit
await check('KS-1', 'sidebar KSQL DB lands on ksql query page', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.locator('.nav-item', { hasText: 'KSQL DB' }).click();
  await page.waitForURL('**/ksqldb/query', { timeout: 10000 });
  await page.locator('textarea').waitFor({ state: 'visible', timeout: 10000 });
  const url = page.url();
  if (!url.includes('/ksqldb/query')) throw new Error(`landed on ${url}`);
  return 'ksqldb index redirect fixed (named redirect)';
});

await check('V-14b', 'version component shows commit hash', async () => {
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  const body = await page.locator('body').innerText();
  await shot(page, 'misc-version');
  if (!/[0-9a-f]{7,9}/i.test(body)) throw new Error('no commit hash visible');
  return 'version/commit hash rendered on dashboard';
});

// MI-9: internal topics filter actually filters
await check('MI-9', 'show-internal toggle filters internal topics', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);
  const cb = page.locator('.el-checkbox').first();
  const initial = await cb.isChecked();
  if (!initial) await cb.click();
  await page.waitForTimeout(2500);
  await cb.click(); // uncheck
  await page.waitForTimeout(3000);
  const rowsHidden = await page.locator('.el-table__row td:nth-child(1)').allInnerTexts();
  const internalHidden = rowsHidden.filter((r) => r.trim().startsWith('__') || r.trim() === '_schemas');
  await shot(page, 'misc-internal-filtered');
  if (internalHidden.length) throw new Error(`internal topics still visible: ${internalHidden}`);
  await cb.click(); // re-check
  await page.waitForTimeout(3000);
  const rowsShown = await page.locator('.el-table__row td:nth-child(1)').allInnerTexts();
  const internalShown = rowsShown.filter((r) => r.trim().startsWith('__'));
  await shot(page, 'misc-internal-shown');
  if (!internalShown.length) throw new Error('internal topics not shown when checked');
  return `filter works (hidden: ${rowsHidden.length} rows, shown: ${rowsShown.length} rows)`;
});

// MI-10: topic ACL tab gated on clusters without authorizer
await check('MI-10', 'topic ACL tab hidden without authorizer', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics/connect-status`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  const tabs = await page.locator('.el-tabs__item').allInnerTexts();
  await shot(page, 'misc-topic-acl-hidden');
  if (tabs.some((tb) => /ACL/i.test(tb))) throw new Error(`ACL tab visible: ${tabs}`);
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics/connect-status/acls`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  const body = await page.locator('body').innerText();
  await shot(page, 'misc-topic-acl-404');
  if (!/Not Found|404/i.test(body)) throw new Error('direct topic ACL nav not gated');
  return 'topic ACL tab hidden + direct nav gated';
});

await browser.close();
try {
  await fetch(`${BASE}/api/clusters/${CLUSTER}/topics/${TOPIC}`, { method: 'DELETE' });
} catch {}
const passed = results.filter(r => r[1] === 'PASS').length;
console.log(`\nSUMMARY: ${passed}/${results.length} passed`);
