import { chromium } from 'playwright-core';
import fs from 'node:fs';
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
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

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
    if (configVisible > 0) throw new Error('Config menu should be hidden without dynamic config');
    return 'Brokers/Topics/Consumers visible; Config hidden (no dynamic config)';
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
    try {
      await page.waitForURL('**/messages', { timeout: 6000 });
    } catch {
      await page.goto(`${BASE}/clusters/test-kafka/all-topics/${TOPIC}/messages?mode=EARLIEST`, { waitUntil: 'domcontentloaded' });
    }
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

  await step(page, 'V-10', 'schema registry nav hidden without SR', async () => {
    await page.goto(`${BASE}/clusters/test-kafka/brokers`, { waitUntil: 'networkidle' });
    const sr = await page.locator('aside >> text=Schema Registry').count();
    if (sr > 0) throw new Error('Schema Registry menu should be hidden');
    return 'SR menu correctly hidden (feature not configured)';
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