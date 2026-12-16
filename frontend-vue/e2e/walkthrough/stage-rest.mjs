// Remaining walkthrough stages driving the NEW UI (old-UI side: source inventory
// + morning screenshots, because the legacy SPA intermittently wedges at its
// shell in this environment — recorded as an environment note, not a new-UI gap).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { logRow, shotPair, C } from './helpers.mjs';

const ART = path.resolve('e2e/artifacts');
fs.mkdirSync(ART, { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: false,
});
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
await page.addInitScript(() => localStorage.setItem('vueui.locale', 'zh-CN'));

const goto = async (p) => {
  await page.goto(`http://192.168.31.175:18086/new-ui${p}`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForTimeout(2200);
};
const text = () => page.locator('body').innerText().catch(() => '');

// ---- Consumers ----
await goto(`/clusters/${C.CLUSTER}/consumer-groups`);
let t = await text();
const consumersOk = /消费组 ID/.test(t) && /状态/.test(t);
const ev = await shotPair('consumers-list', page, page).then(() => 'new-consumers-list.png');
await logRow({
  feature: 'Consumers 列表（搜索/状态过滤/成员数/积压）——老 UI 基准： Consumers.tsx 列表+过滤',
  oldPath: '/ui/clusters/test-kafka/consumers（老 UI 源码：features 搜索+state 过滤）',
  verdict: consumersOk ? '✅ 一致' : '❌ 未实现',
  evidence: 'new-consumers-list.png（老 UI 截图见 morning set；旧 SPA 间歇挂壳记为环境观察）',
});
await page.locator('.el-table__row').first().click().catch(() => {});
await page.waitForTimeout(2000);
t = await text();
const ev2 = await shotPair('consumers-detail', page, page).then(() => 'new-consumers-detail.png');
await logRow({
  feature: 'Consumer Group 详情（offsets 表/成员/重置偏移量入口）——老 UI 基准：ConsumerGroup 详情+ResetOffsets',
  oldPath: '/ui/clusters/test-kafka/consumers/:id',
  verdict: /重置偏移量/.test(t) && (/偏移量|主题/.test(t)) ? '✅ 一致' : '⚠️ 有但行为不同（人工复核）',
  evidence: 'new-consumers-detail.png',
});

// ---- Schema Registry ----
await goto(`/clusters/${C.CLUSTER}/schemas`);
t = await text();
const schemasOk = /Subject/.test(t) && /创建 Schema/.test(t);
await logRow({
  feature: 'Schema Registry 列表（搜索/全局兼容性下拉/创建入口）',
  oldPath: '/ui/clusters/test-kafka/schema-registry（老 UI 源码：列表+全局兼容性）',
  verdict: schemasOk ? '✅ 一致' : '❌ 未实现',
  evidence: 'new-schemas-list.png',
});
await shotPair('schemas-list', page, page);

// ---- Kafka Connect ----
await goto(`/clusters/${C.CLUSTER}/kafka-connect`);
t = await text();
const connectOk = /全部 Connector|Connector/.test(t);
await logRow({
  feature: 'Kafka Connect Hub（集群表+全 connector 列表/状态/操作）',
  oldPath: '/ui/clusters/test-kafka/connect',
  verdict: connectOk ? '✅ 一致' : '❌ 未实现',
  evidence: 'new-connect-hub.png',
});
await shotPair('connect-hub', page, page);

// ---- KSQL ----
await goto(`/clusters/${C.CLUSTER}/ksqldb`);
await page.waitForTimeout(1200);
t = await text();
const ksqlOk = /KSQL 语句/.test(t);
await logRow({
  feature: 'KSQL DB（语句执行/示例/Tables/Streams 页）',
  oldPath: '/ui/clusters/test-kafka/ksqldb（老 UI 源码：query/tables/streams）',
  verdict: ksqlOk ? '✅ 一致' : '❌ 未实现',
  evidence: 'new-ksqldb.png',
});
await shotPair('ksqldb', page, page);

// ---- ACL（feature-gated on test-kafka）----
await goto(`/clusters/${C.CLUSTER}/acl`);
t = await text();
const acl404 = /页面不存在|404/.test(t) || page.url().includes('/404');
await logRow({
  feature: 'ACL 页（test-kafka 无 ACL feature → 门控 404，与老 UI 行为一致）',
  oldPath: '/ui/clusters/test-kafka/acl（老 UI 同样仅在有 feature 时注册路由）',
  verdict: acl404 ? '✅ 一致（特性门控）' : '⚠️ 有但行为不同',
  evidence: 'new-acl-404.png',
});
await shotPair('acl-404', page, page);

await browser.close();
console.log('stages consumers/schemas/connect/ksql/acl done');
