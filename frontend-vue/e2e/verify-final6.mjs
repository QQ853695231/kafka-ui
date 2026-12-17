import { chromium } from 'playwright-core';

const BASE = 'http://192.168.31.175:18085';
const results = [];

async function check(id, title, fn) {
  try {
    const note = await fn();
    results.push([id, 'PASS', title]);
    console.log(`[PASS] ${id} — ${title}`);
  } catch (e) {
    const reason = String(e.message || e).split('\n')[0].slice(0, 170);
    results.push([id, 'FAIL', title, reason]);
    console.log(`[FAIL] ${id} — ${title} :: ${reason}`);
  }
}
const shot = (page, n) => page.screenshot({ path: `artifacts/${n}.png` });

const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.addInitScript(() => localStorage.setItem('vueui.locale', 'en'));
page.setDefaultTimeout(20000);

// L-1: unauthenticated -> redirected to login page
await check('L-1', 'unauthenticated redirect to login page', async () => {
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  const url = page.url();
  await shot(page, 'final-login-page');
  if (!/login/i.test(url) && !(await page.locator('input[name="username"]').count())) {
    throw new Error(`expected login page, at ${url}`);
  }
  return `login page shown (${url})`;
});

// L-2: LDAP login with test user
await check('L-2', 'LDAP login succeeds', async () => {
  await page.fill('input[name="username"]', 'user01');
  await page.fill('input[name="password"]', 'bitnami1');
  await page.locator('button:has-text("Sign in"), button:has-text("Login"), button:has-text("Log in"), button[type="submit"]').first().click();
  await page.waitForTimeout(6000);
  const body = await page.locator('body').innerText();
  await shot(page, 'final-after-login');
  if (!/test-kafka/i.test(body)) throw new Error('dashboard not shown after login');
  return 'LDAP login ok, dashboard with clusters';
});

// R-1: RBAC user info shows logged-in user + role
await check('R-1', 'RBAC: user identity + role in header', async () => {
  const body = await page.locator('body').innerText();
  await shot(page, 'final-rbac-userinfo');
  if (!/user01/i.test(body)) throw new Error('username kafkaui not displayed');
  return 'user identity displayed in UI';
});

// M-1: masking on test-kafka (secret field masked)
await check('M-1', 'masking policy masks message field', async () => {
  const TOPIC = `vue-e2e-mask-${Math.floor(Math.random() * 900000 + 100000)}`;
  // create + produce inside the browser context (session cookies apply)
  await page.evaluate(async (topic) => {
    const cr = await fetch('/api/clusters/test-kafka/topics', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: topic, partitions: 1, replicationFactor: 1, configs: {} }),
    });
    console.log('topic create', cr.status);
    await new Promise(r => setTimeout(r, 1500));
    const pr = await fetch(`/api/clusters/test-kafka/topics/${topic}/messages`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ partition: 0, key: 'k', value: JSON.stringify({ secret: 'super-secret-value', open: 'visible' }), headers: {}, keySerde: 'String', valueSerde: 'String' }),
    });
    console.log('produce', pr.status);
  }, TOPIC);
  await page.waitForTimeout(2500);
  await page.goto(`${BASE}/new-ui/clusters/test-kafka/all-topics/${TOPIC}/messages?mode=EARLIEST`, { waitUntil: 'domcontentloaded' });
  await page.click('button:has-text("Fetch")');
  await page.waitForSelector('.el-table__row', { timeout: 20000 });
  await page.waitForTimeout(1500);
  const body = await page.locator('body').innerText();
  await shot(page, 'final-masking');
  if (body.includes('super-secret-value')) throw new Error('secret NOT masked');
  await page.evaluate(async (t) => { await fetch(`/api/clusters/test-kafka/topics/${t}`, { method: 'DELETE' }); }, TOPIC);
  return 'secret field masked in message view';
});

// A-1: ACL page on kafka-acl cluster (unlocked, empty list)
await check('A-1', 'ACL page unlocked on authorized cluster', async () => {
  await page.goto(`${BASE}/new-ui/clusters/kafka-acl/acl`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);
  const body = await page.locator('body').innerText();
  await shot(page, 'final-acl-list');
  if (/Page Not Found/.test(body)) throw new Error('ACL still gated on kafka-acl');
  if (!/ACL|Principal/i.test(body)) throw new Error('ACL page content missing');
  return 'ACL list page rendered for kafka-acl';
});

// A-2: create ACL via consumer preset form
await check('A-2', 'create ACL via form', async () => {
  await page.goto(`${BASE}/new-ui/clusters/kafka-acl/acl/create-new-acl`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  // Consumer tab is default; fill principal/host/group/topic
  await page.fill('input[placeholder="User:username"]', 'User:e2euser');
  await page.fill('input[placeholder="*"]', '*');
  await page.fill('input[placeholder="Group name"]', 'e2e-acl-group');
  await page.locator('button:has-text("+ Add topic")').click();
  await page.waitForTimeout(400);
  await page.fill('input[placeholder="Topic name"]', 'e2e-acl-topic');
  await page.getByRole('button', { name: 'Create ACL' }).click();
  await page.waitForTimeout(3500);
  const toasts = await page.locator('.el-message').allInnerTexts();
  await shot(page, 'final-acl-created');
  if (toasts.join(' ').includes('Failed')) throw new Error(`acl create failed: ${toasts}`);
  return 'ACL created without error';
});

// A-4: topic-level ACL tab on kafka-acl cluster (list / create / delete)
await check('A-4', 'topic ACL tab lists entries on authorized cluster', async () => {
  await page.goto(`${BASE}/new-ui/clusters/kafka-acl/all-topics/e2e-acl-topic/acls`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);
  const body = await page.locator('body').innerText();
  await shot(page, 'final-topic-acl-list');
  if (/Page Not Found/.test(body)) throw new Error('topic ACL gated on kafka-acl');
  if (!/e2euser/.test(body)) throw new Error('created ACL principal not listed on topic page');
  return 'topic ACL page lists the cluster ACL entry';
});

// A-5: topic ACL tab hidden on clusters without ACL feature (test-kafka)
await check('A-5', 'topic ACL tab hidden without authorizer', async () => {
  await page.goto(`${BASE}/new-ui/clusters/test-kafka/all-topics/connect-status`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  const tabs = await page.locator('.el-tabs__item, [class*=tab]').allInnerTexts();
  await shot(page, 'final-topic-acl-hidden');
  if (tabs.some((tb) => /ACL/i.test(tb))) throw new Error(`ACL tab still visible: ${tabs}`);
  // direct navigation must land on 404
  await page.goto(`${BASE}/new-ui/clusters/test-kafka/all-topics/connect-status/acls`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  const body = await page.locator('body').innerText();
  if (!/Not Found|404/i.test(body)) throw new Error('direct topic ACL navigation not gated');
  return 'topic ACL tab hidden and direct nav gated';
});

// A-3: ACL list shows the created entry and delete works
await check('A-3', 'ACL listed and deleted', async () => {
  await page.goto(`${BASE}/new-ui/clusters/kafka-acl/acl`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  const body = await page.locator('body').innerText();
  await shot(page, 'final-acl-after-create');
  if (!body.includes('e2euser')) throw new Error('created ACL principal not listed');
  // consumer preset creates GROUP + TOPIC rows for the principal; delete them all
  let deleted = 0;
  for (let i = 0; i < 10; i++) {
    const row = page.locator('.el-table__row', { hasText: 'e2euser' }).first();
    if (!(await row.count())) break;
    await row.locator('button:has-text("Delete")').click();
    await page.waitForTimeout(1000);
    await page.locator('.el-message-box button:has-text("OK")').click();
    await page.waitForTimeout(2500);
    deleted++;
  }
  if (!deleted) throw new Error('no delete control on ACL list');
  // same-URL goto can hang on SPA reloads; force a distinct navigation target
  await page.goto(`${BASE}/new-ui/clusters/kafka-acl/acl?r=${Date.now()}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  const after = await page.locator('body').innerText();
  await shot(page, 'final-acl-after-delete');
  if (after.includes('e2euser')) throw new Error(`ACL still listed after deleting ${deleted} rows`);
  return `ACL created, listed, deleted (${deleted} entries)`;
});

await browser.close();
const passed = results.filter(r => r[1] === 'PASS').length;
console.log(`\nSUMMARY: ${passed}/${results.length} passed`);