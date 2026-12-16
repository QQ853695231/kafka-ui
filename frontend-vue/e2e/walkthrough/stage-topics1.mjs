// Stage 3: Topics deep walk (list → overview → messages → settings/edit) — paired.
import { connect, shotPair, logRow, textOf, C } from './helpers.mjs';

const { browser, oldPage, newPage, done } = await connect();

const oldGoto = async (p) => {
  await oldPage.goto(`${C.OLD}/ui${p}`, { waitUntil: 'domcontentloaded' });
  await oldPage.waitForTimeout(3000);
};
const newGoto = async (p) => {
  await newPage.goto(`${C.NEW}${p}`, { waitUntil: 'domcontentloaded' });
  await newPage.waitForTimeout(2200);
};

// pair: topics list (search/sort/internal toggle)
await oldGoto(`/clusters/${C.CLUSTER}/topics`);
const oldListText = await textOf(oldPage);
await newGoto(`/clusters/${C.CLUSTER}/all-topics`);
const newListText = await textOf(newPage);
const ev1 = await shotPair('topics-list', oldPage, newPage);
const oldFeatures = {
  search: /Search/i.test(oldListText),
  internalToggle: /Internal Topics|Show Internal/i.test(oldListText),
  addTopic: /Add a Topic/i.test(oldListText),
  csv: /Export CSV|Download/i.test(oldListText),
};
const newFeatures = {
  search: /按主题名称搜索/.test(newListText),
  internalToggle: /显示内部主题/.test(newListText),
  addTopic: /创建主题/.test(newListText),
  csv: /下载 CSV/.test(newListText),
};
const listMissing = [];
if (oldFeatures.search && !newFeatures.search) listMissing.push('搜索');
if (oldFeatures.internalToggle && !newFeatures.internalToggle) listMissing.push('内部主题开关');
if (oldFeatures.addTopic && !newFeatures.addTopic) listMissing.push('Add a Topic');
if (oldFeatures.csv && !newFeatures.csv) listMissing.push('Export CSV');
await logRow({
  feature: 'Topics 列表（搜索/内部主题开关/新建/CSV/排序/分页）',
  oldPath: `/ui/clusters/${C.CLUSTER}/topics`,
  verdict: listMissing.length ? `❌ 未实现（${listMissing.join('/')}）` : '✅ 一致',
  evidence: ev1,
  fix: listMissing.join('/'),
});

// pair: topic overview (pick a real topic with data: connect-status)
const TOPIC = 'connect-status';
await oldGoto(`/clusters/${C.CLUSTER}/topics/${TOPIC}`);
const oldOverview = await textOf(oldPage);
await newGoto(`/clusters/${C.CLUSTER}/all-topics/${TOPIC}`);
const newOverview = await textOf(newPage);
const ev2 = await shotPair('topics-overview', oldPage, newPage);
const ovOld = /Partitions|Replication/i.test(oldOverview);
const ovNew = /分区数|副本因子/.test(newOverview);
await logRow({
  feature: `Topic 概览页（${TOPIC}：分区表 leader/replicas/offsets + 指标卡）`,
  oldPath: `/ui/clusters/${C.CLUSTER}/topics/${TOPIC}`,
  verdict: ovOld && ovNew ? '✅ 一致' : '⚠️ 有但行为不同（人工复核截图）',
  evidence: ev2,
});

// pair: messages tab with partition filter + produce button
await oldPage.locator('text=Messages').first().click().catch(() => {});
await oldPage.waitForTimeout(2500);
const newMsgTab = newPage.locator('.el-tabs__item', { hasText: '消息' });
if (await newMsgTab.count()) { await newMsgTab.click().catch(() => {}); await newPage.waitForTimeout(1800); }
const oldMsg = await textOf(oldPage);
const newMsg = await textOf(newPage);
const ev3 = await shotPair('topics-messages', oldPage, newPage);
const msgChecks = {
  oldFilters: /Partition|Serde|Filter/i.test(oldMsg),
  newFilters: /分区|反序列化|过滤/.test(newMsg),
  oldProduce: /Produce Message/i.test(oldMsg),
  newProduce: /发送消息/.test(newMsg),
};
const msgMissing = [];
if (msgChecks.oldProduce && !msgChecks.newProduce) msgMissing.push('发送消息入口');
await logRow({
  feature: 'Topic 消息页（分区选择/Serde/过滤/拉取/发送消息入口）',
  oldPath: `/ui/clusters/${C.CLUSTER}/topics/${TOPIC}/messages`,
  verdict: msgMissing.length ? `❌ 未实现（${msgMissing.join('/')}）` : '✅ 一致',
  evidence: ev3,
  fix: msgMissing.join('/'),
});

// pair: settings tab (configs + edit + RF editor)
await oldPage.locator('text=Settings').first().click().catch(() => {});
await oldPage.waitForTimeout(2500);
const newSettingsTab = newPage.locator('.el-tabs__item', { hasText: '设置' });
if (await newSettingsTab.count()) { await newSettingsTab.click().catch(() => {}); await newPage.waitForTimeout(1500); }
const oldSettings = await textOf(oldPage);
const newSettings = await textOf(newPage);
const ev4 = await shotPair('topics-settings', oldPage, newPage);
const setOld = /cleanup.policy|retention/i.test(oldSettings);
const setNew = /cleanup\.policy|retention|配置项/.test(newSettings);
await logRow({
  feature: 'Topic 设置页（configs 表/编辑设置/副本因子入口）',
  oldPath: `/ui/clusters/${C.CLUSTER}/topics/${TOPIC}/settings`,
  verdict: setOld && setNew ? '✅ 一致' : '⚠️ 有但行为不同（人工复核）',
  evidence: ev4,
});

await done();
await browser.close();
console.log('stage topics part1 done');
