import { chromium } from 'playwright-core';

const BASE = process.env.BASE || 'http://localhost:3001';
const tag = process.argv[2] || 'mid';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.setDefaultTimeout(30000);

const TOPICS = await fetch(`${BASE}/api/clusters/test-kafka/topics`).then(r => r.json()).catch(() => ({ topics: [] }));
const topic = (TOPICS.topics || []).find(t => !t.internal)?.name || 'connect-configs';

const pages = [
  ['dashboard', `/clusters/test-kafka`],
  ['brokers', `/clusters/test-kafka/brokers`],
  ['topics', `/clusters/test-kafka/all-topics`],
  ['topic-overview', `/clusters/test-kafka/all-topics/${topic}`],
  ['topic-messages', `/clusters/test-kafka/all-topics/${topic}/messages`],
  ['topic-settings', `/clusters/test-kafka/all-topics/${topic}/settings`],
  ['consumers', `/clusters/test-kafka/consumer-groups`],
  ['schemas', `/clusters/test-kafka/schemas`],
  ['connect', `/clusters/test-kafka/kafka-connect/connectors`],
  ['ksqldb', `/clusters/test-kafka/ksqldb/query`],
  ['appconfig', `/clusters/test-kafka/config`],
];

for (const theme of ['light', 'dark']) {
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate((t) => localStorage.setItem('vueui.theme-mode', t), theme);
  for (const [name, path] of pages) {
    try {
      await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(2200);
      await page.screenshot({ path: `artifacts/unslop-${tag}-${name}-${theme}.png` });
      console.log(`shot ${name} ${theme}`);
    } catch (e) {
      console.log(`FAIL ${name} ${theme}: ${String(e.message).split('\n')[0]}`);
    }
  }
}
await browser.close();
console.log('done', tag);
