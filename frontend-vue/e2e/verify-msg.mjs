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
  const parts = await page.locator('.messages-list .el-table__row td:nth-child(1)').allInnerTexts();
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

// M-4: row selection opens master-detail panel
await check('M-4', 'selecting a row shows details panel', async () => {
  await page.locator('.messages-list .el-table__row').first().click();
  await page.waitForTimeout(800);
  const panel = await page.locator('.message-panel').innerText().catch(() => '');
  await shot(page, 'msg-select-panel');
  if (!panel || /Select a message/.test(panel)) throw new Error('details panel not shown');
  if (!/Partition|分区/.test(panel) || !/Offset|偏移/.test(panel)) throw new Error('panel lacks meta');
  return 'details panel shows selected message';
});

// M-4b: selection switches to the clicked row
await check('M-4b', 'selection follows clicked row', async () => {
  // with real server-side filtering M-3 leaves a single row; clear the filter
  // and refetch so the selection test has rows to switch between
  await page.fill('input[placeholder="Search string filter"]', '');
  await page.click('button:has-text("Fetch")');
  await page.waitForFunction(() => document.querySelectorAll('.el-table__row').length > 2, { timeout: 15000 });
  await page.waitForTimeout(800);
  await page.locator('.messages-list .el-table__row').nth(1).click();
  await page.waitForTimeout(600);
  const p1 = await page.locator('.message-panel__meta').innerText().catch(() => '');
  await page.locator('.messages-list .el-table__row').nth(2).click();
  await page.waitForTimeout(600);
  const p2 = await page.locator('.message-panel__meta').innerText().catch(() => '');
  await shot(page, 'msg-select-switch');
  if (p1 === p2) throw new Error(`panel did not switch: ${p1}`);
  return 'panel follows selection';
});

// M-4c: HEX dump + numeric reinterpret from raw bytes
await check('M-4c', 'format switch renders HEX and numeric reinterpret', async () => {
  await page.locator('.msg-format-select').first().click();
  await page.waitForTimeout(600);
  await page.locator('.el-select-dropdown__item:visible', { hasText: /HEX 转储|HEX dump/ }).first().click();
  await page.waitForTimeout(800);
  const hex = await page.locator('.message-panel__content').first().innerText().catch(() => '');
  await shot(page, 'msg-format-hex');
  if (!/^[0-9a-f]{8}\s{2}/m.test(hex)) throw new Error('no hex dump rendered');
  // numeric reinterpret: key tab uses bytes "k-2" etc; produce gives string bytes → int32 decode of "k-2" ascii
  await page.locator('.msg-format-select').first().click();
  await page.waitForTimeout(600);
  await page.locator('.el-select-dropdown__item:visible', { hasText: /数值重解释|Numeric reinterpret/ }).first().click();
  await page.waitForTimeout(800);
  const num = await page.locator('.numeric-grid').innerText().catch(() => '');
  await shot(page, 'msg-format-numeric');
  if (!/int32/.test(num)) throw new Error('numeric grid missing');
  // JSON pretty
  await page.locator('.msg-format-select').first().click();
  await page.waitForTimeout(600);
  await page.locator('.el-select-dropdown__item:visible', { hasText: /JSON/ }).first().click();
  await page.waitForTimeout(800);
  const js = await page.locator('.message-panel').innerText().catch(() => '');
  await shot(page, 'msg-format-json');
  if (!js.includes('"tag"')) throw new Error('json pretty missing');
  return 'HEX/numeric/JSON formats render';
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

// M-8: internal topic partition dropdowns + tailing runtime control
await check('M-8', 'internal topic partition dropdowns and tailing countdown', async () => {
  // internal topic from the mm2 mirror set
  const list = await fetch(`${BASE}/api/clusters/${CLUSTER}/topics?showInternal=true`).then((r) => r.json());
  const names = (list.topics || []).map((t) => t.name);
  const internal = names.find((n) => n.startsWith('__consumer_offsets')) || names.find((n) => n.startsWith('mm2')) || 'connect-status';
  await page.goto(`${BASE}/clusters/${CLUSTER}/all-topics/${internal}/messages?mode=EARLIEST`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  await page.locator('.el-select').nth(2).click();
  await page.waitForTimeout(800);
  const opts = await page.locator('.el-select-dropdown__item:visible').allInnerTexts();
  await shot(page, 'msg-internal-partitions');
  if (!opts.length) throw new Error(`partition filter empty on internal topic ${internal}`);
  await page.keyboard.press('Escape');
  // tailing runtime countdown
  await page.locator('.el-select').nth(1).click();
  await page.waitForTimeout(500);
  await page.locator('.el-select-dropdown__item:visible', { hasText: /Tailing|实时/ }).first().click();
  await page.waitForTimeout(600);
  const runtimeSel = page.locator('.runtime-select');
  if (await runtimeSel.count()) {
    await runtimeSel.click();
    await page.waitForTimeout(500);
    await page.locator('.el-select-dropdown__item:visible', { hasText: '30 s' }).first().click();
    await page.waitForTimeout(400);
    await page.click('button:has-text("Fetch")');
    await page.waitForTimeout(1200);
    const remaining = await page.locator('.runtime-remaining').innerText().catch(() => '');
    await shot(page, 'msg-tailing-countdown');
    if (!/00:(2[5-9]|3\d)|00:30/.test(remaining) && !/Remaining/i.test(remaining)) throw new Error(`countdown not shown: ${remaining}`);
    // manual stop
    await page.click('button:has-text("Stop")');
    await page.waitForTimeout(1000);
    const fetching = await page.locator('.runtime-remaining').count();
    await shot(page, 'msg-tailing-stopped');
    // after manual stop the countdown badge disappears (isFetching=false)
    if (fetching) throw new Error('countdown still running after manual stop');
  }
  return `internal topic ${internal} partitions + tailing runtime OK`;
});

await browser.close();

// cleanup
try {
  await fetch(`${BASE}/api/clusters/${CLUSTER}/topics/${TOPIC}`, { method: 'DELETE' });
} catch {}
const passed = results.filter(r => r[1] === 'PASS').length;
console.log(`\nSUMMARY: ${passed}/${results.length} passed`);
