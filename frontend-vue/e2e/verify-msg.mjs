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

const TOPIC = `vue-e2e-msg-${Math.floor(Math.random() * 900000 + 100000)}`;

// setup: topic with 2 partitions + 6 messages via UI dialog
await check('SETUP', 'topic 2 partitions + 6 messages via UI', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics/create-new-topic`, { waitUntil: 'domcontentloaded' });
  await page.fill('input[placeholder="Topic name"]', TOPIC);
  await page.locator('.el-input-number input').first().fill('2');
  await page.getByRole('button', { name: 'Create topic' }).click();
  await page.waitForURL(`**/all-topics/${TOPIC}`, { timeout: 15000 });
  for (let i = 0; i < 6; i++) {
    await page.click('button:has-text("Produce Message")');
    await page.fill('.el-dialog textarea >> nth=0', `msg-key-${i}`);
    await page.fill('.el-dialog textarea >> nth=1', JSON.stringify({ i, tag: i === 3 ? 'needle-1' : 'filler', celmark: i === 4 }));
    await page.locator('.el-dialog').getByRole('button', { name: 'Send' }).click();
    await page.waitForTimeout(900);
  }
  return 'topic + 6 messages produced via dialog';
});

// M-1: EARLIEST fetch shows all messages
await check('M-1', 'messages EARLIEST fetch shows produced messages', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics/${TOPIC}/messages?mode=EARLIEST`, { waitUntil: 'domcontentloaded' });
  await page.click('button:has-text("Fetch")');
  await page.waitForSelector('.el-table__row', { timeout: 20000 });
  const rows = await page.locator('.el-table__row').count();
  await shot(page, 'msg-earliest');
  if (rows < 4) throw new Error(`only ${rows} rows`);
  return `${rows} message rows rendered`;
});

// M-2: partition filter
await check('M-2', 'partition filter to partition 0', async () => {
  const partsel = page.locator('.el-select').nth(2); // [0]=header tz, [1]=mode, [2]=partitions(allow-create), [3]=keySerde, [4]=valueSerde
  await partsel.click();
  await page.waitForTimeout(500);
  await partsel.locator('input').fill('0');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  await page.click('button:has-text("Fetch")');
  await page.waitForFunction(() => document.querySelectorAll('.el-table__row').length > 0, { timeout: 15000 });
  await page.waitForTimeout(1500);
  const parts = await page.locator('.el-table__row td:nth-child(2)').allInnerTexts();
  await shot(page, 'msg-partition-filter');
  const uniq = [...new Set(parts.map(p => p.trim()))];
  if (uniq.length !== 1 || !/0/.test(uniq[0])) throw new Error(`partitions seen: ${uniq.join(',')}`);
  return 'all rows partition 0';
});

// M-3: string search filter
await check('M-3', 'search string filter matches needle', async () => {
  await page.fill('input[placeholder="Search string filter"]', 'needle-1');
  await page.click('button:has-text("Fetch")');
  await page.waitForFunction(() => document.querySelectorAll('.el-table__row').length > 0, { timeout: 15000 });
  await page.waitForTimeout(1500);
  const rows = await page.locator('.el-table__row').count();
  await shot(page, 'msg-string-filter');
  if (rows === 0) throw new Error('no rows matched needle-1');
  const body = await page.locator('body').innerText();
  if (!body.includes('needle-1')) throw new Error('needle-1 not in view');
  return 'string filter matched';
});

// M-4: message details expand
await check('M-4', 'message row expand shows details', async () => {
  await page.fill('input[placeholder="Search string filter"]', '');
  await page.click('button:has-text("Fetch")');
  await page.waitForTimeout(2000);
  await page.locator('.el-table__expand-icon').first().click();
  await page.waitForTimeout(1200);
  const expanded = await page.locator('.el-table__expanded-cell').count();
  await shot(page, 'msg-details-expand');
  if (expanded === 0) throw new Error('no expanded cell');
  return 'expand shows metadata/headers section';
});

// M-4b: expand is per-row, not shared across rows
await check('M-4b', 'expand toggles only the clicked row', async () => {
  const icons = page.locator('.el-table__expand-icon');
  await icons.first().click(); // collapse the row expanded by M-4
  await page.waitForTimeout(600);
  let expanded = await page.locator('.el-table__expanded-cell').count();
  if (expanded !== 0) throw new Error(`could not collapse, ${expanded} still expanded`);
  await icons.nth(1).click();
  await page.waitForTimeout(800);
  expanded = await page.locator('.el-table__expanded-cell').count();
  if (expanded !== 1) throw new Error(`expected only row 2 expanded, got ${expanded}`);
  await icons.nth(2).click();
  await page.waitForTimeout(800);
  expanded = await page.locator('.el-table__expanded-cell').count();
  if (expanded !== 2) throw new Error(`expected rows 2+3 coexisting, got ${expanded}`);
  await icons.nth(1).click();
  await page.waitForTimeout(800);
  expanded = await page.locator('.el-table__expanded-cell').count();
  if (expanded !== 1) throw new Error(`expected only row 3 after collapsing row 2, got ${expanded}`);
  await shot(page, 'msg-expand-per-row');
  return 'per-row expand independent';
});

// M-5: CEL smart filter test + apply
await check('M-5', 'CEL smart filter test + apply', async () => {
  await page.fill('textarea[placeholder*="CEL smart filter"]', "record.value.contains('celmark')");
  await page.click('button:has-text("Test filter")');
  await page.waitForTimeout(2500);
  const t1 = await page.locator('.el-message').allInnerTexts();
  await shot(page, 'msg-cel-test');
  if (t1.join(' ').includes('Filter test failed')) throw new Error(`test failed: ${t1}`);
  await page.click('button:has-text("Apply filter")');
  await page.waitForTimeout(2500);
  const t2 = await page.locator('.el-message').allInnerTexts();
  await shot(page, 'msg-cel-apply');
  if (t2.join(' ').includes('Failed to register')) throw new Error(`apply failed: ${t2}`);
  if (!t2.join(' ').match(/Smart filter registered/)) throw new Error(`no registration toast: ${t2}`);
  return 'CEL filter tested and registered';
});

// M-6: clear messages via actions
await check('M-6', 'clear messages via actions menu', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics/${TOPIC}`, { waitUntil: 'domcontentloaded' });
  await page.click('button:has-text("Actions")');
  await page.click('text=Clear messages');
  await page.waitForTimeout(1200);
  await shot(page, 'msg-clear-dialog');
  await page.click('.el-message-box button:has-text("OK"), .el-message-box button:has-text("Confirm")');
  await page.waitForTimeout(2500);
  const toast = await page.locator('.el-message').allInnerTexts();
  await shot(page, 'msg-clear-after');
  if (toast.join(' ').includes('Failed')) throw new Error(`clear failed: ${toast}`);
  return 'clear messages executed without error';
});

// M-7: serde select options present
await check('M-7', 'serde selects expose options', async () => {
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics/${TOPIC}/messages?mode=EARLIEST`, { waitUntil: 'domcontentloaded' });
  await page.locator('.el-select').nth(3).click();
  await page.waitForSelector('.el-select-dropdown__item:visible', { timeout: 15000 });
  const opts = await page.locator('.el-select-dropdown__item:visible').allInnerTexts();
  await shot(page, 'msg-serdes');
  if (opts.length === 0) throw new Error('no key serde options');
  return `key serdes: ${opts.slice(0, 4).join(', ')}`;
});

await browser.close();

// cleanup
try {
  await fetch(`${BASE}/api/clusters/${CLUSTER}/topics/${TOPIC}`, { method: 'DELETE' });
} catch {}
const passed = results.filter(r => r[1] === 'PASS').length;
console.log(`\nSUMMARY: ${passed}/${results.length} passed`);
