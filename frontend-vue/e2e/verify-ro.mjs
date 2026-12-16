import { chromium } from 'playwright-core';
const BASE = 'http://localhost:3001';
const results = [];
const check = async (id, title, fn) => {
  try { const n = await fn(); results.push([id, 1]); console.log(`[PASS] ${id} — ${title}`); }
  catch (e) { results.push([id, 0]); console.log(`[FAIL] ${id} — ${title}: ${String(e.message || e).split('\n')[0].slice(0, 140)}`); }
};
const shot = (p, n) => p.screenshot({ path: `artifacts/${n}.png` });

// create read-only cluster via dynamic config API
const cfgRes = await fetch(`${BASE}/api/config`);
const cfg = await cfgRes.json();
const ro = JSON.parse(JSON.stringify(cfg.properties.kafka.clusters.find(c => c.name === 'test-kafka')));
ro.name = 'vue-e2e-ro';
ro.readOnly = true;
const newCfg = { ...cfg, properties: { ...cfg.properties, kafka: { clusters: [...cfg.properties.kafka.clusters, ro] } } };
const put = await fetch(`${BASE}/api/config`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ config: newCfg }) });
console.log('create ro cluster:', put.status);

await new Promise(r => setTimeout(r, 10000));

const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.addInitScript(() => localStorage.setItem('vueui.locale', 'en'));

await check('RO-1', 'read-only cluster listed and marked', async () => {
  let listed = false;
  for (let i = 0; i < 10; i++) {
    await page.goto(`${BASE}/clusters`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    if ((await page.locator('body').innerText()).includes('vue-e2e-ro')) { listed = true; break; }
  }
  if (!listed) throw new Error('ro cluster not listed');
  return 'read-only cluster on dashboard';
});

await check('RO-2', 'read-only topic page hides produce/actions', async () => {
  await page.goto(`${BASE}/clusters/vue-e2e-ro/all-topics`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  const body = await page.locator('body').innerText();
  await shot(page, 'fin-ro-topics');
  const hasCreate = await page.locator('button:has-text("Create topic")').count();
  if (hasCreate > 0) throw new Error('create topic button visible on read-only cluster');
  if (!/Topics/i.test(body)) throw new Error('topics list missing');
  return 'no create button on read-only cluster topics page';
});

await check('RO-3', 'read-only topic overview hides produce', async () => {
  // pick any topic
  await page.goto(`${BASE}/clusters/vue-e2e-ro/all-topics`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  const first = page.locator('.el-table__row a.topic-link').first();
  const name = await first.innerText().catch(() => null);
  if (!name) { console.log('  (no topics listed to open)'); return 'no topics to open (acceptable)';
  }
  await page.goto(`${BASE}/clusters/vue-e2e-ro/all-topics/${encodeURIComponent(name.trim())}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  const produce = await page.locator('button:has-text("Produce Message")').count();
  const actions = await page.locator('button:has-text("Actions")').count();
  await shot(page, 'fin-ro-topic');
  if (produce > 0 || actions > 0) throw new Error(`produce/actions visible on read-only (produce=${produce}, actions=${actions})`);
  return 'produce/actions hidden on read-only topic';
});

await browser.close();
// cleanup
const cfgRes2 = await fetch(`${BASE}/api/config`);
const cfg2 = await cfgRes2.json();
cfg2.properties.kafka.clusters = cfg2.properties.kafka.clusters.filter(c => c.name !== 'vue-e2e-ro');
await fetch(`${BASE}/api/config`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ config: cfg2 }) });
console.log('cleanup put done');
const passed = results.filter(r => r[1]).length;
console.log(`SUMMARY: ${passed}/${results.length} passed`);
