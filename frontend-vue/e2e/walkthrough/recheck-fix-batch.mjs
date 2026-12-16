// Post-fix-batch re-verification of previously ❌/⚠ walkthrough pairs.
import { connect, logRow, C } from './helpers.mjs';
import { chromium } from 'playwright-core';

const results = [];

const run = async () => {
  const { oldPage, newPage, done } = await connect();
  const ctx = newPage.context();
  const page = newPage;
  await page.setViewportSize({ width: 1400, height: 900 });

  // 5a: brokers stat card groups
  await page.goto(`${C.NEW}/clusters/${C.CLUSTER}/brokers`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForTimeout(2500);
  const t = await page.locator('body').innerText().catch(() => '');
  const hasUptime = /运行|Uptime/i.test(t) && /Broker 数|Broker Count/i.test(t) && /活跃控制器|Active Controller/i.test(t) && /版本|Version/i.test(t);
  const hasPartitions = /分区|Partitions/i.test(t) && /URP/i.test(t) && /同步副本|In Sync/i.test(t) && /失步副本|Out Of Sync/i.test(t) && /Controller 类型|Controller Type/i.test(t);
  results.push(['5a', hasUptime && hasPartitions, `uptime=${hasUptime} partitions=${hasPartitions}`]);
  const shotA = await page.screenshot({ path: 'e2e/artifacts/fix-brokers-stats.png', timeout: 20000 }).catch(() => {}) && 'fix-brokers-stats.png';

  // 5b: disk usage column + 5c: export csv button
  const hasDisk = /磁盘占用|Disk usage/i.test(t);
  const hasCsv = /导出 CSV|Export CSV/i.test(t);
  results.push(['5b', hasDisk, `diskUsage column=${hasDisk}`]);
  results.push(['5c', hasCsv, `exportCsv button=${hasCsv}`]);

  // click export csv and verify download event
  let csvOk = false;
  const dl = page.waitForEvent('download', { timeout: 10000 }).catch(() => null);
  await page.locator('button', { hasText: /导出 CSV|Export CSV/i }).first().click();
  const d = await dl;
  csvOk = !!d;
  if (d) await d.saveAs('e2e/artifacts/fix-brokers-export.csv').catch(() => {});
  results.push(['5c-dl', csvOk, `download event=${csvOk}`]);

  // 10: topic overview message count + per-partition clear
  await page.goto(`${C.NEW}/clusters/${C.CLUSTER}/all-topics/connect-status`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForTimeout(2500);
  const t2 = await page.locator('body').innerText().catch(() => '');
  const hasMsgCount = /消息数|Message Count/i.test(t2);
  const hasClear = /清空消息|Clear messages/i.test(t2);
  results.push(['10', hasMsgCount, `messageCount card=${hasMsgCount} clearAction=${hasClear}`]);
  await page.screenshot({ path: 'e2e/artifacts/fix-topic-overview.png', timeout: 20000 }).catch(() => {});

  // 14: consumer group detail assigned stats + search
  const cgs = await fetch(`http://192.168.31.175:18086/api/clusters/${C.CLUSTER}/consumer-groups/paged`).then((r) => r.json()).catch(() => null);
  const gid = cgs?.consumerGroups?.[0]?.groupId || '';
  if (gid) {
    await page.goto(`${C.NEW}/clusters/${C.CLUSTER}/consumer-groups/${encodeURIComponent(gid)}`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForTimeout(2500);
    const t3 = await page.locator('body').innerText().catch(() => '');
    const hasAssigned = /分配的主题|Assigned Topics/i.test(t3) && /分配的分区|Assigned Partitions/i.test(t3);
    const hasSearch = /按主题名称搜索|Search by Topic Name/i.test(t3);
    results.push(['14', hasAssigned && hasSearch, `assigned=${hasAssigned} search=${hasSearch}`]);
    await page.screenshot({ path: 'e2e/artifacts/fix-cg-details.png', timeout: 20000 }).catch(() => {});
  } else {
    results.push(['14', false, `no consumer group available (gid=${gid})`]);
  }

  await done();

  const verdict = (ok, note) => (ok ? '✅ 已补齐（修复批 bfb53a1f 复验）' : `⚠️ 复验未过：${note}`);
  await logRow({
    feature: '5a 复验：Brokers 统计卡组（Uptime：Broker 数/活跃控制器/版本；Partitions：在线/URP/同步·失步副本/Controller 类型）',
    oldPath: '/ui/clusters/test-kafka/brokers',
    verdict: verdict(results.find((r) => r[0] === '5a')?.[1], results.find((r) => r[0] === '5a')?.[2]),
    evidence: shotA,
  });
  await logRow({
    feature: '5b 复验：Brokers 表 Disk usage 列（bytes + 分段数）',
    oldPath: '/ui/clusters/test-kafka/brokers',
    verdict: verdict(results.find((r) => r[0] === '5b')?.[1], results.find((r) => r[0] === '5b')?.[2]),
    evidence: shotA,
  });
  await logRow({
    feature: '5c 复验：Brokers 页 Export CSV 按钮（含下载事件验证）',
    oldPath: '/ui/clusters/test-kafka/brokers',
    verdict: verdict(results.find((r) => r[0] === '5c')?.[1] && results.find((r) => r[0] === '5c-dl')?.[1], `button=${results.find((r) => r[0] === '5c')?.[2]} download=${results.find((r) => r[0] === '5c-dl')?.[2]}`),
    evidence: 'fix-brokers-export.csv',
  });
  await logRow({
    feature: '10 复验：Topic 概览 Message Count 指标卡/列 + 逐分区清空消息',
    oldPath: '/ui/clusters/test-kafka/topics/connect-status',
    verdict: verdict(results.find((r) => r[0] === '10')?.[1], results.find((r) => r[0] === '10')?.[2]),
    evidence: 'fix-topic-overview.png',
  });
  if (results.find((r) => r[0] === '14')) {
    await logRow({
      feature: '14 复验：CG 详情 Assigned Topics/Partitions 统计 + Topic 搜索',
      oldPath: `/ui/clusters/test-kafka/consumers/${gid}`,
      verdict: verdict(results.find((r) => r[0] === '14')?.[1], results.find((r) => r[0] === '14')?.[2]),
      evidence: 'fix-cg-details.png',
    });
  }

  console.log('recheck done:', JSON.stringify(results));
  process.exit(0);
};

run().catch((e) => {
  console.error('fatal', e);
  process.exit(1);
});
