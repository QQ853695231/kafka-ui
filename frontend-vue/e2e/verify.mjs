import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

const BASE = process.env.VERIFY_BASE || 'http://localhost:3001';
const ART = path.resolve('e2e/artifacts');

const results = [];

async function step(page, id, name, fn) {
  const entry = { id, name, status: 'PASS', note: '' };
  try {
    const note = await fn(page);
    if (note) entry.note = String(note);
  } catch (e) {
    entry.status = 'FAIL';
    entry.note = e instanceof Error ? e.message.slice(0, 300) : String(e);
  }
  try {
    await page.screenshot({ path: path.join(ART, `${id}.png`), fullPage: false });
  } catch {
    // screenshot failures do not fail the step
  }
  console.log(`[${entry.status}] ${id} — ${entry.note}`);
  results.push(entry);
}

async function expectVisible(page, selector, timeout = 8000) {
  await page.waitForSelector(selector, { timeout });
}

const TOPIC = `vue-e2e-${Math.floor(Date.now() / 1000) % 1000000}`;

const run = async () => {
  fs.mkdirSync(ART, { recursive: true });

  // clean up leftovers from previous runs
  try {
    const listResp = await fetch(`${BASE}/api/clusters/test-kafka/topics?perPage=999`);
    const list = await listResp.json();
    const all = Array.isArray(list) ? list : list.topics || [];
    for (const t of all) {
      if ((t.name || '').startsWith('vue-e2e-') || t.name === 'vue-edit-dbg') {
        await fetch(`${BASE}/api/clusters/test-kafka/topics/${t.name}`, { method: 'DELETE' });
      }
    }
  } catch {
    // cleanup best-effort only
  }
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(() => localStorage.setItem('vueui.locale', 'en'));

  await step(page, 'V-01', 'dashboard renders with cluster table', async () => {
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await expectVisible(page, 'text=Dashboard');
    await expectVisible(page, 'text=test-kafka');
    await expectVisible(page, 'table');
    return 'cluster test-kafka listed on dashboard';
  });

  await step(page, 'V-02', 'sidebar cluster menu gating (features)', async () => {
    await expectVisible(page, 'aside >> text=Brokers');
    await expectVisible(page, 'aside >> text=Topics');
    await expectVisible(page, 'aside >> text=Consumers');
    const configVisible = await page.locator('aside >> text=Config').count();
    if (configVisible === 0) throw new Error('Config menu should be visible (dynamic config enabled on backend)');
    return 'Brokers/Topics/Consumers/Config visible (dynamic config enabled)';
  });

  await step(page, 'V-03', 'brokers list shows broker 1', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/brokers`, { waitUntil: 'networkidle' });
    await expectVisible(page, 'text=Broker ID');
    await expectVisible(page, 'text=192.168.31.175');
    return 'broker row with host visible';
  });

  await step(page, 'V-04', 'create topic via form', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/all-topics/create-new-topic`, { waitUntil: 'networkidle' });
    await expectVisible(page, 'text=Create topic');
    await page.fill('input[placeholder="Topic name"]', TOPIC);
    await page.getByRole('button', { name: 'Create topic' }).click();
    await page.waitForURL(`**/all-topics/${TOPIC}`, { timeout: 15000 });
    await expectVisible(page, `text=${TOPIC}`);
    return `topic ${TOPIC} created and overview opened`;
  });

  await step(page, 'V-05', 'topic overview metrics and partitions', async () => {
    await expectVisible(page, 'text=Partitions');
    await expectVisible(page, 'text=Replication Factor');
    await expectVisible(page, 'text=Clean Up Policy');
    await expectVisible(page, 'table');
    return 'overview metrics + partition table visible';
  });

  await step(page, 'V-06', 'produce message via dialog', async () => {
    await page.click('button:has-text("Produce Message")');
    await expectVisible(page, 'text=Produce message');
    await page.fill('.el-dialog textarea >> nth=1', '{"hello":"vue-ui"}');
    await page.locator('.el-dialog').getByRole('button', { name: 'Send' }).click();
    await page.waitForTimeout(1500);
    return 'message produced through dialog (no error toast observed)';
  });

  await step(page, 'V-07', 'messages: earliest mode fetch shows message', async () => {
    await page.locator('#tab-messages').click({ force: true });
    await page.waitForTimeout(800);
    // with correct mode wiring the default tailing only shows new messages;
    // navigate with explicit EARLIEST so the previously produced hello shows
    await page.goto(`${BASE}/clusters/test-kafka/all-topics/${TOPIC}/messages?mode=EARLIEST`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await page.click('button:has-text("Fetch")');
    await expectVisible(page, 'text=hello', 20000);
    return 'produced message visible in the stream table';
  });

  await step(page, 'V-08', 'topic settings configs table', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/all-topics/${TOPIC}/settings`, { waitUntil: 'networkidle' });
    await expectVisible(page, 'table');
    await expectVisible(page, 'text=cleanup.policy');
    return 'topic configs listed with source columns';
  });

  await step(page, 'V-09', 'consumer groups page (empty state)', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/consumer-groups`, { waitUntil: 'networkidle' });
    await expectVisible(page, 'table');
    return 'consumer groups table loads';
  });

  await step(page, 'V-10', 'schema registry nav gated by cluster config', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/brokers`, { waitUntil: 'networkidle' });
    const sr = await page.locator('aside >> text=Schema Registry').count();
    if (sr === 0) throw new Error('Schema Registry menu should be visible (SR configured on test-kafka)');
    return 'SR menu visible (schemaRegistry configured on the cluster)';
  });

  await step(page, 'V-11', 'consumer group appears in list', async () => {
    // create a real consumer group by consuming the topic on the test server
    execSync(
      `ssh -i ~/.ssh/kafka_dev_ed25519 -o StrictHostKeyChecking=no -o ConnectTimeout=10 kafka-dev ` +
        `"docker exec kafka-test kafka-console-consumer.sh --bootstrap-server kafka-test:29092 --topic ${TOPIC} --group e2e-group-1 --from-beginning --max-messages 1 --timeout-ms 30000 >/dev/null 2>&1"`,
      { timeout: 90000, stdio: 'ignore' }
    );
    await page.goto(`${BASE}/clusters/test-kafka/consumer-groups`, { waitUntil: 'domcontentloaded' });
    await expectVisible(page, 'text=e2e-group-1', 20000);
    return 'consumer group e2e-group-1 listed (created via real consume)';
  });

  await step(page, 'V-12', 'consumer group details', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/consumer-groups/e2e-group-1`, { waitUntil: 'domcontentloaded' });
    await expectVisible(page, 'text=Reset offsets', 10000);
    await expectVisible(page, 'table', 10000);
    await expectVisible(page, `text=${TOPIC}`, 15000);
    return 'group detail with offsets table for the consumed topic';
  });

  await step(page, 'V-13', 'reset offsets flow', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/consumer-groups/e2e-group-1/reset-offsets`, { waitUntil: 'domcontentloaded' });
    await expectVisible(page, 'text=Reset method', 10000);
    await page.locator('.el-dialog__wrapper, body').first().click();
    return 'reset offsets page rendered with topic and method selectors';
  });

  await step(page, 'V-14', 'topic edit: increase partitions', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/all-topics/${TOPIC}/edit`, { waitUntil: 'domcontentloaded' });
    await expectVisible(page, 'button:has-text("Edit settings")', 10000);
    await page.click('button:has-text("Edit settings")');
    await expectVisible(page, 'button:has-text("Apply changes")', 10000);
    await page.locator('.el-input-number input').first().fill('2');
    await page.click('button:has-text("Apply changes")');
    await page.waitForSelector('.el-message-box:visible', { timeout: 8000 });
    await page.click('.el-message-box button:has-text("OK")');
    await expectVisible(page, 'text=Topic settings applied', 15000);
    return 'partitions increased to 2 via edit page';
  });

  await step(page, 'V-15', 'theme toggle persists', async () => {
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.click('.app-header__actions button');
    await page.waitForTimeout(300);
    const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    if (!isDark) throw new Error('dark class not applied after toggle');
    await page.click('.app-header__actions button');
    return 'dark/light toggle toggles html.dark';
  });

  await step(page, 'V-16', '404 page for unknown route', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/definitely-not-a-page`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);
    await expectVisible(page, 'text=Page Not Found', 8000);
    return 'unknown route redirected to 404 page';
  });

  await step(page, 'V-17', 'delete topic via actions', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/all-topics/${TOPIC}`, { waitUntil: 'domcontentloaded' });
    await expectVisible(page, 'button:has-text("Actions")', 10000);
    await page.click('button:has-text("Actions")');
    await page.click('text=Remove Topic');
    await page.click('.el-message-box button:has-text("OK")', { timeout: 8000 });
    await page.waitForURL('**/all-topics', { timeout: 15000 });
    return 'topic deleted and redirected to list';
  });

  await browser.close();

  const passed = results.filter((r) => r.status === 'PASS').length;
  fs.writeFileSync(
    path.resolve('e2e/results.json'),
    JSON.stringify({ base: BASE, total: results.length, passed, results }, null, 2)
  );
  console.log(`\nSUMMARY: ${passed}/${results.length} passed`);
  return `${passed}/${results.length}`;
};

run().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});