// Stage 1: Dashboard + cluster landing (paired).
import { connect, shotPair, logRow, textOf, C } from './helpers.mjs';

const { browser, oldPage, newPage, done } = await connect();

// pair 1: dashboard lists the cluster with stats
await oldPage.goto(`${C.OLD}/`, { waitUntil: 'domcontentloaded' });
await oldPage.waitForTimeout(3500);
await newPage.goto(`${C.NEW}/`, { waitUntil: 'domcontentloaded' });
await newPage.waitForTimeout(3500);
const oldText = await textOf(oldPage);
const newText = await textOf(newPage);
let verdict = '✅ 一致';
const notes = [];
if (!oldText.includes('test-kafka') || !newText.includes('test-kafka')) { verdict = '❌ 未实现'; notes.push('cluster card missing'); }
const ev = await shotPair('dash-cluster', oldPage, newPage);
await logRow({ feature: 'Dashboard：集群卡片（名称/版本/broker 数/在线状态）', oldPath: `${C.OLD}/`, verdict, evidence: ev, fix: notes.join('; ') });

// pair 2: dashboard production/consumption metrics section
const oldHasRates = /Production|Consumption|In|Out/i.test(oldText);
const newHasRates = /生产速率|消费速率/.test(newText);
await logRow({
  feature: 'Dashboard：生产/消费速率指标',
  oldPath: `${C.OLD}/`,
  verdict: oldHasRates && newHasRates ? '✅ 一致' : '⚠️ 有但行为不同',
  evidence: ev,
  fix: oldHasRates && newHasRates ? '' : '速率展示口径需核对（老 UI 每集群卡片，新 UI 集群落地页统计卡）',
});

// pair 3: click into cluster → brokers landing (old) vs cluster landing stats (new)
await oldPage.locator('text=test-kafka').first().click().catch(() => {});
await oldPage.waitForTimeout(3000);
await newPage.locator('.nav-cluster__name', { hasText: 'test-kafka' }).click().catch(() => {});
await newPage.waitForTimeout(2500);
const oldUrl = oldPage.url();
const newUrl = newPage.url();
const oldCluster = await textOf(oldPage);
const newCluster = await textOf(newPage);
const pair3ok = oldUrl.includes('/clusters/test-kafka') && newUrl.includes('/clusters/test-kafka');
const ev3 = await shotPair('dash-cluster-landing', oldPage, newPage);
await logRow({
  feature: '集群落地页（点击集群名进入，统计卡：版本/Broker/分区/主题/速率）',
  oldPath: oldUrl.replace(C.OLD, ''),
  verdict: pair3ok ? '✅ 一致' : '⚠️ 有但行为不同',
  evidence: ev3,
  fix: pair3ok ? '' : `老 ${oldUrl} vs 新 ${newUrl}`,
});

// pair 4: sidebar navigation completeness (both UIs)
const newNav = ['仪表盘', 'Broker', '主题', '消费者组', 'Schema Registry', 'Kafka Connect', 'KSQL DB', '配置'];
const missing = newNav.filter((n) => !newCluster.includes(n));
const oldNavOk = /Brokers|Topics|Consumers/i.test(oldCluster);
const ev4 = await shotPair('dash-sidebar', oldPage, newPage);
await logRow({
  feature: '侧栏导航完整性（集群子导航 8 项）',
  oldPath: oldUrl.replace(C.OLD, ''),
  verdict: missing.length === 0 && oldNavOk ? '✅ 一致' : `❌ 未实现（缺 ${missing.join('/') || '无'}）`,
  evidence: ev4,
  fix: missing.length ? '补侧栏项' : '',
});

await done();
await browser.close();
console.log('stage dashboard done');
