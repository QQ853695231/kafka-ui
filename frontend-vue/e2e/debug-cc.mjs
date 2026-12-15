import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('response', async r => {
  if (r.url().includes('/kafka-connect') || r.url().includes('/connects/')) {
    console.log('RESP', r.status(), r.request().method(), r.url().slice(-70));
  }
});
const NAME = `e2e-ccdebug-${Date.now() % 100000}`;
await page.goto('http://localhost:3001/clusters/test-kafka/kafka-connect/connectors/create-new?connect=connect', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await page.locator('.connector-form .el-select').first().click();
await page.waitForTimeout(600);
await page.locator('.el-select-dropdown__item:visible', { hasText: 'MirrorSourceConnector' }).first().click();
await page.fill('input[placeholder="Connector name"]', NAME);
await page.fill('textarea[placeholder*="connector.class"]', JSON.stringify({
  'connector.class': 'org.apache.kafka.connect.mirror.MirrorSourceConnector',
  'tasks.max': '1',
  'source.cluster.bootstrap.servers': 'kafka-test:29092',
  'source.cluster.alias': 'e2e-src',
  'target.cluster.bootstrap.servers': 'kafka-test:29092',
  'target.cluster.alias': 'e2e-dst',
  topics: 'vue-e2e-mirror-src',
  'replication.factor': '1',
  'sync.topic.acls.enabled': 'false',
}));
await page.getByRole('button', { name: 'Create connector' }).click();
await page.waitForTimeout(5000);
console.log('URL:', page.url());
console.log('toasts:', (await page.locator('.el-message').allInnerTexts()).join('|'));
console.log('NAME=', NAME);
await browser.close();
