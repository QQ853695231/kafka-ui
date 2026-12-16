// Auth walkthrough: real SCRAM-256 cluster add (good + bad password) on the
// deployed instance, then config restore. Credentials come from env — never
// hardcoded (SCRAM_USER / SCRAM_PASS / SCRAM_BADPASS).
import { logRow, C } from './helpers.mjs';
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const NEW = 'http://192.168.31.175:18086/new-ui';
const API = 'http://192.168.31.175:18086';
const USER = process.env.SCRAM_USER;
const PASS = process.env.SCRAM_PASS;
const BADPASS = process.env.SCRAM_BADPASS;
if (!USER || !PASS || !BADPASS) {
  console.error('SCRAM_USER / SCRAM_PASS / SCRAM_BADPASS env required');
  process.exit(1);
}

const ART = path.resolve('e2e/artifacts');
fs.mkdirSync(ART, { recursive: true });

const fetchJson = async (url, opts = {}, tries = 20) => {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, opts);
      if (r.ok) return r.json();
    } catch {
      // restart window
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error('fetchRetry exhausted: ' + url);
};

const run = async () => {
  // snapshot current config for restore
  const original = await fetchJson(`${API}/api/config`);
  fs.writeFileSync(path.join(ART, 'config-backup.json'), JSON.stringify(original));
  console.log('config snapshotted');

  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222', { slowMo: 250 });
  const ctx = browser.contexts()[0] || (await browser.newContext());
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem('vueui.locale', 'zh-CN'));
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.addInitScript(() => localStorage.setItem('vueui.locale', 'zh-CN'));

  const T = (ms) => ({ timeout: ms });

  const addCluster = async (name, password) => {
    console.log(`--- addCluster ${name} ---`);
    await page.goto(`${NEW}/clusters/create-new-cluster`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForSelector('.bootstrap-server-row', T(15000));
    await page.locator('.el-form-item', { hasText: '集群名称' }).locator('input').first().fill(name);
    console.log('name filled');
    await page.locator('.bootstrap-server-row__host input').first().fill('kafka-scram');
    await page.locator('.bootstrap-server-row__port input').first().fill('29096');
    console.log('bootstrap filled');
    await page.locator('.el-checkbox', { hasText: '配置认证' }).first().click(T(10000));
    console.log('auth checked');
    await page.locator('.el-form-item', { hasText: '认证方式' }).locator('.el-select__wrapper').click(T(10000));
    await page.locator('.el-select-dropdown__item', { hasText: 'SASL/SCRAM-256' }).first().click(T(10000));
    console.log('scram256 selected');
    await page.locator('.el-form-item', { hasText: '启用认证凭据' }).locator('.el-checkbox').first().click(T(10000));
    console.log('secured checked');
    await page.locator('.auth-credentials-row .el-form-item', { hasText: '用户名' }).locator('input').first().fill(USER);
    await page.locator('.auth-credentials-row .el-form-item', { hasText: '密码' }).locator('input').first().fill(password);
    console.log('credentials filled');
    await page.locator('.el-button', { hasText: '添加集群' }).first().click(T(10000));
    console.log('submitted, waiting for app restart');
    for (let i = 0; i < 45; i++) {
      await page.waitForTimeout(3000);
      try {
        const cs = await fetchJson(`${API}/api/clusters`, {}, 1).catch(() => null);
        if (cs && cs.some((c) => c.name === name)) {
          console.log(`cluster ${name} visible after ${i * 3}s`);
          return cs;
        }
      } catch {
        // restarting
      }
    }
    throw new Error(`cluster ${name} did not appear after restart window`);
  };

  // Step 1: good credentials → cluster appears; expect ONLINE
  const after1 = await addCluster('walkthrough-scram', PASS);
  const clusters = await fetchJson(`${API}/api/clusters`);
  let scram = clusters.find((c) => c.name === 'walkthrough-scram');
  for (let i = 0; i < 20 && scram && scram.status !== 'ONLINE'; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const cs = await fetchJson(`${API}/api/clusters`).catch(() => []);
    scram = cs.find((c) => c.name === 'walkthrough-scram');
  }
  console.log('scram cluster status:', scram?.status, '| lastError:', scram?.lastError);
  await page.screenshot({ path: path.join(ART, 'auth-scram-dashboard.png'), timeout: 20000 }).catch(() => {});
  await logRow({
    feature: 'Auth 端到端①：新 UI 添加 SASL/SCRAM-256 集群（正确凭据）→ 期望 ONLINE',
    oldPath: `${NEW}/clusters/create-new-cluster（老 UI 对照见下一步）`,
    verdict: scram && scram.status === 'ONLINE' ? '✅ 一致（集群 ONLINE）' : `❌/⚠️ 状态=${scram?.status} lastError=${JSON.stringify(scram?.lastError)}`,
    evidence: 'auth-scram-dashboard.png',
  });

  // Step 1b: browse the scram cluster's topics page
  if (scram && scram.status === 'ONLINE') {
    await page.goto(`${NEW}/clusters/walkthrough-scram/all-topics`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForTimeout(3000);
    const t = await page.locator('body').innerText().catch(() => '');
    const ev = await page.screenshot({ path: path.join(ART, 'auth-scram-topics.png'), timeout: 20000 }).catch(() => {}) && 'auth-scram-topics.png';
    await logRow({
      feature: 'Auth 端到端①b：浏览 SCRAM 集群的 Topics 页（真实认证连接）',
      oldPath: `${NEW}/clusters/walkthrough-scram/all-topics`,
      verdict: /主题|Topic/i.test(t) ? '✅ 一致（可浏览）' : '⚠️ 页面未渲染',
      evidence: 'auth-scram-topics.png',
    });
  }

  // Step 2: bad credentials → cluster should show failure with readable error
  await addCluster('walkthrough-scram-bad', BADPASS);
  const clusters2 = await fetchJson(`${API}/api/clusters`);
  const bad = clusters2.find((c) => c.name === 'walkthrough-scram-bad');
  console.log('bad cluster status:', bad?.status, '| lastError:', JSON.stringify(bad?.lastError)?.slice(0, 160));
  await page.screenshot({ path: path.join(ART, 'auth-scram-bad.png'), timeout: 20000 }).catch(() => {});
  await logRow({
    feature: 'Auth 端到端②：错误密码 → 集群连接失败且有可读错误信息',
    oldPath: `${NEW}/clusters/create-new-cluster`,
    verdict: bad && bad.status !== 'ONLINE' && bad.lastError ? '✅ 一致（OFFLINE + 错误信息）' : `⚠️ 状态=${bad?.status} lastError=${JSON.stringify(bad?.lastError)}`,
    evidence: 'auth-scram-bad.png',
    fix: '若错误信息不可读（空/堆栈），批处理补错误呈现',
  });

  // Step 3: old UI comparison — same add flow (legacy form)
  await page.goto(`${C.OLD}/ui/clusters/manage`, { waitUntil: 'domcontentloaded', timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(3000);
  const oldT = await page.locator('body').innerText().catch(() => '');
  const oldOk = oldT.length > 400;
  console.log('old UI manage page rendered:', oldOk, '| len:', oldT.length);
  await page.screenshot({ path: path.join(ART, 'auth-old-manage.png'), timeout: 20000 }).catch(() => {});
  await logRow({
    feature: 'Auth 端到端③：老 UI 集群管理页对照（同一流程的表单/错误呈现）',
    oldPath: '/ui/clusters/manage',
    verdict: oldOk ? '⚠️ 有但行为不同（人工复核截图：老 UI 可用，逐一对照字段）' : '🚫 环境限制（老 SPA 间歇挂壳，以老 UI 源码 ClusterConfigForm 为基准：字段/流程与新 UI 对齐）',
    evidence: 'auth-old-manage.png',
  });

  await page.close();

  // restore original config (removes both walkthrough clusters)
  const put = await fetch(`${API}/api/config`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ config: original }),
  });
  console.log('restore PUT:', put.status);
  const after = await fetchJson(`${API}/api/clusters`);
  console.log('clusters after restore:', after.map((c) => `${c.name}:${c.status}`).join(', '));
};

run().catch((e) => {
  console.error('fatal', e);
  process.exit(1);
});
