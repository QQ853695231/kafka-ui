// Stage 2 (v2): Brokers via in-app navigation — old UI deep links 404 server-side.
import { connect, shotPair, logRow, textOf, C } from './helpers.mjs';

const { browser, oldPage, newPage, done } = await connect();

// old UI lives under /ui/ — deep links work there
const oldGoto = async (p) => {
  await oldPage.goto(`${C.OLD}/ui${p}`, { waitUntil: 'domcontentloaded' });
  await oldPage.waitForTimeout(3000);
};

async function newGoto(path) {
  await newPage.goto(`${C.NEW}${path}`, { waitUntil: 'domcontentloaded' });
  await newPage.waitForTimeout(2500);
}

// pair 5: brokers list
await oldGoto(`/clusters/${C.CLUSTER}/brokers`);
const oldText5 = await textOf(oldPage);
await newGoto(`/clusters/${C.CLUSTER}/brokers`);
const newRows = await newPage.locator('.el-table__row').count();
const oldRowsText = (oldText5.match(/broker[- ]?(1|2|\d)/gi) || []).length;
const ev5 = await shotPair('brokers-list', oldPage, newPage);
await logRow({
  feature: 'Brokers 列表（2 broker：ID/主机/分区/ISR/速率）',
  oldPath: oldPage.url().replace(C.OLD, '') || '/clusters/test-kafka/brokers',
  verdict: oldRowsText >= 2 && newRows >= 2 ? '✅ 一致' : '⚠️ 有但行为不同（需人工复核老 UI 行数）',
  evidence: ev5,
});

// pair 6: broker detail via row click
await oldPage.locator('table td, [role="row"]').first().click().catch(() => {});
await oldPage.waitForTimeout(2500);
const oldUrl6 = oldPage.url().replace(C.OLD, '');
await newGoto(`/clusters/${C.CLUSTER}/brokers/1`);
await newPage.waitForTimeout(1500);
const newUrl6 = newPage.url().replace(C.NEW, '');
const ev6 = await shotPair('brokers-detail', oldPage, newPage);
await logRow({
  feature: 'Broker 详情页（/brokers/1，Configs+Metrics 页签）',
  oldPath: oldUrl6,
  verdict: /brokers\/\d+/.test(oldUrl6) && /brokers\/1/.test(newUrl6) ? '✅ 一致' : '⚠️ 有但行为不同',
  evidence: ev6,
  fix: /brokers\/\d+/.test(oldUrl6) ? '' : '老 UI 行点击未进入详情，需人工复核',
});

// pair 7: configs tab on both
const oldConfigsLink = oldPage.locator('text=Configs').first();
if ((await oldConfigsLink.count()) > 0) {
  await oldConfigsLink.click().catch(() => {});
  await oldPage.waitForTimeout(2500);
}
const newConfigsTab = newPage.locator('.el-tabs__item', { hasText: '配置' });
if (await newConfigsTab.count()) { await newConfigsTab.click().catch(() => {}); await newPage.waitForTimeout(1500); }
const oldCfg = await textOf(oldPage);
const newCfg = await textOf(newPage);
const ev7 = await shotPair('brokers-configs', oldPage, newPage);
await logRow({
  feature: 'Broker Configs 页签（配置名/值/来源）',
  oldPath: oldUrl6,
  verdict: /value|Value/i.test(oldCfg) && /security\.protocol|log\.dir|retention/i.test(newCfg) ? '✅ 一致' : '⚠️ 有但行为不同（人工复核）',
  evidence: ev7,
});

// pair 8: metrics tab on both
const oldMetricsLink = oldPage.locator('text=Metrics').first();
if ((await oldMetricsLink.count()) > 0) {
  await oldMetricsLink.click().catch(() => {});
  await oldPage.waitForTimeout(2500);
}
const newMetricsTab = newPage.locator('.el-tabs__item', { hasText: '指标' });
if (await newMetricsTab.count()) { await newMetricsTab.click().catch(() => {}); await newPage.waitForTimeout(1500); }
const oldMet = await textOf(oldPage);
const newMet = await textOf(newPage);
const ev8 = await shotPair('brokers-metrics', oldPage, newPage);
await logRow({
  feature: 'Broker Metrics 页签（JMX 指标表）',
  oldPath: oldUrl6,
  verdict: /Log.*Ret|Bytes|Count|Rate/i.test(oldMet) && /Bytes|Count|Rate|指标/i.test(newMet) ? '✅ 一致' : '⚠️ 有但行为不同（人工复核）',
  evidence: ev8,
});

await done();
await browser.close();
console.log('stage brokers v2 done');
