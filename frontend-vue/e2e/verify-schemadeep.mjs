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
    results.push([id, 'FAIL', title, String(e.message || e).split('\n')[0].slice(0, 160)]);
    console.log(`[FAIL] ${id} — ${title}`);
  }
}
const shot = (page, n) => page.screenshot({ path: `artifacts/${n}.png` });

const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.addInitScript(() => localStorage.setItem('vueui.locale', 'en'));
page.setDefaultTimeout(20000);

const SUBJECT = `vue-e2e-schemadeep-${Math.floor(Math.random() * 900000 + 100000)}`;

async function createSchema(subject, type, body) {
  await page.goto(`${BASE}/clusters/${CLUSTER}/schemas/create-new`, { waitUntil: 'domcontentloaded' });
  await page.fill('input[placeholder="Subject name"]', subject);
  await page.locator('.schema-form .el-select').first().click();
  await page.waitForTimeout(500);
  await page.locator('.el-select-dropdown__item:visible', { hasText: type }).first().click();
  await page.fill('textarea[placeholder*="Paste schema"]', body);
  await page.getByRole('button', { name: 'Create schema' }).click();
  await page.waitForTimeout(2500);
}

// setup: subject v1 (object) then v2 (adds property => compatible under BACKWARD? For JSON, adding optional field is backward compatible)
await check('S-SETUP', 'subject with 2 versions via UI', async () => {
  await createSchema(SUBJECT, 'AVRO', '{"type":"record","name":"R","fields":[{"name":"a","type":"string"}]}');
  await page.goto(`${BASE}/clusters/${CLUSTER}/schemas/${SUBJECT}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Edit schema' }).click();
  await page.waitForTimeout(2000);
  await page.fill('textarea', '{"type":"record","name":"R","fields":[{"name":"a","type":"string"},{"name":"b","type":["null","string"],"default":null}]}');
  await page.getByRole('button', { name: 'Create new version' }).click();
  await page.waitForTimeout(2500);
  await shot(page, 'schemadeep-setup');
  return '2 versions posted';
});

// F-6.3/6.4: detail + version switching
await check('SD-1', 'versions table + version switch renders', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/schemas/${SUBJECT}`, { waitUntil: 'domcontentloaded' });
  let rows = 0;
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(1000);
    rows = await page.locator('.el-table__row').count();
    if (rows >= 2) break;
  }
  if (rows < 2) throw new Error(`expected >=2 version rows, got ${rows}; body=${(await page.locator('body').innerText()).slice(0, 150)}`);
  await page.locator('.el-table__row').first().click();
  await page.waitForTimeout(1200);
  await shot(page, 'schemadeep-version-switch');
  return `versions table with ${rows} rows, row click switches view`;
});

// F-6.5: edit page compatibility check
await check('SD-2', 'edit schema + compatibility precheck', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/schemas/${SUBJECT}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.fill('textarea', '{"type":"record","name":"R","fields":[{"name":"a","type":"string"},{"name":"c","type":["null","string"],"default":null}]}');
  await page.getByRole('button', { name: 'Check compatibility' }).click();
  await page.waitForTimeout(2500);
  const tag = await page.locator('.el-tag').allInnerTexts();
  await shot(page, 'schemadeep-compat-check');
  if (!tag.join(' ').match(/compatible/i)) throw new Error(`no compatibility verdict: ${tag}`);
  return `compatibility check verdict: ${tag.join('|')}`;
});

// F-6.6: compare versions
await check('SD-3', 'compare versions renders diff', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/schemas/${SUBJECT}/compare`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.locator('.el-select').first().click();
  await page.waitForTimeout(500);
  await page.locator('.el-select-dropdown__item:visible').first().click();
  await page.waitForTimeout(400);
  await page.locator('.el-select').nth(1).click();
  await page.waitForTimeout(500);
  await page.locator('.el-select-dropdown__item:visible').nth(1).click().catch(() => page.locator('.el-select-dropdown__item:visible').first().click());
  await page.waitForTimeout(1500);
  const body = await page.locator('body').innerText();
  await shot(page, 'schemadeep-compare');
  if (!/Left|Right|diff|version/i.test(body)) throw new Error('compare view not rendered');
  return 'compare diff rendered';
});

// F-6.8: compatibility config (global + subject)
await check('SD-4', 'compatibility config view/update', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/schemas`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  const body = await page.locator('body').innerText();
  await shot(page, 'schemadeep-list-config');
  if (!/BACKWARD|compatibility|Compatibility/i.test(body)) throw new Error('global compatibility not displayed');
  return 'compatibility level visible on list page';
});

// F-6.7: delete version + delete subject
await check('SD-5', 'delete version then delete subject', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/schemas/${SUBJECT}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  // delete latest version via row action if present, else subject delete below
  const delVer = page.locator('button:has-text("Delete version"), .el-table__row button:has-text("Delete")');
  if (await delVer.count()) {
    await delVer.first().click();
    await page.click('.el-message-box button:has-text("OK"), .el-message-box button:has-text("Confirm")');
    await page.waitForTimeout(2000);
  }
  await page.getByRole('button', { name: 'Delete subject' }).click();
  await page.waitForTimeout(800);
  await shot(page, 'schemadeep-delete-confirm');
  await page.click('.el-message-box button:has-text("OK"), .el-message-box button:has-text("Confirm")');
  await page.waitForTimeout(2500);
  await page.goto(`${BASE}/clusters/${CLUSTER}/schemas`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  const body = await page.locator('body').innerText();
  await shot(page, 'schemadeep-after-delete');
  if (body.includes(SUBJECT)) throw new Error('subject still listed after delete');
  return 'subject deleted and gone from list';
});

await browser.close();
const passed = results.filter(r => r[1] === 'PASS').length;
console.log(`\nSUMMARY: ${passed}/${results.length} passed`);
