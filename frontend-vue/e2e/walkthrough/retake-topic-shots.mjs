// Retake overview + settings comparison shots — strictly sequential (one page
// alive at a time; concurrent heavy SPA pages thrash a single Chrome process).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { oldNav } from './helpers.mjs';

const OLD = 'http://192.168.31.175:18086';
const NEW = 'http://192.168.31.175:18086/new-ui';
const TOPIC = 'connect-status';
const ART = path.resolve('e2e/artifacts');
fs.mkdirSync(ART, { recursive: true });

const browser = await chromium.connectOverCDP('http://127.0.0.1:9222', { slowMo: 150 });
const ctx = browser.contexts()[0] || (await browser.newContext());

// --- OLD UI: overview ---
let p = await ctx.newPage();
await p.setViewportSize({ width: 960, height: 900 });
const oldOverviewText = await oldNav(p, `${OLD}/ui/clusters/test-kafka/topics/${TOPIC}`);
await p.screenshot({ path: path.join(ART, 'old-topics-overview.png'), timeout: 20000 }).catch((e) => console.log('shot failed:', String(e).slice(0, 60)));
console.log('OLD overview:', {
  rendered: oldOverviewText.length > 400,
  partitions: /Partitions/i.test(oldOverviewText),
  replication: /Replication/i.test(oldOverviewText),
  cleanUp: /Clean.*?p|[Cc]lean.?up/i.test(oldOverviewText),
  segment: /Segment/i.test(oldOverviewText),
  analysis: /Analysis/i.test(oldOverviewText),
});
await p.close().catch(() => {});

// --- NEW UI: overview ---
p = await ctx.newPage();
await p.addInitScript(() => localStorage.setItem('vueui.locale', 'zh-CN'));
await p.setViewportSize({ width: 960, height: 900 });
await p.goto(`${NEW}/clusters/test-kafka/all-topics/${TOPIC}`, { waitUntil: 'domcontentloaded', timeout: 20000 });
await p.waitForTimeout(2500);
await p.screenshot({ path: path.join(ART, 'new-topics-overview.png'), timeout: 20000 }).catch((e) => console.log('shot failed:', String(e).slice(0, 60)));
const newOverviewText = await p.locator('body').innerText().catch(() => '');
console.log('NEW overview:', {
  partitions: /分区数/.test(newOverviewText),
  replication: /副本因子/.test(newOverviewText),
  cleanUp: /清理策略/.test(newOverviewText),
  segment: /段大小/.test(newOverviewText),
});
await p.close().catch(() => {});

// --- OLD UI: settings tab ---
p = await ctx.newPage();
await p.setViewportSize({ width: 960, height: 900 });
await oldNav(p, `${OLD}/ui/clusters/test-kafka/topics/${TOPIC}`);
await p.locator('text=Settings').first().click().catch(() => {});
await p.waitForTimeout(4000);
const oldSettingsText = await oldNav(p, p.url(), 300);
await p.screenshot({ path: path.join(ART, 'old-topics-settings.png'), timeout: 20000 }).catch((e) => console.log('shot failed:', String(e).slice(0, 60)));
console.log('OLD settings:', {
  configs: /cleanup\.policy/i.test(oldSettingsText),
  editBtn: /Edit settings/i.test(oldSettingsText),
});
await p.close().catch(() => {});

// --- NEW UI: settings tab ---
p = await ctx.newPage();
await p.addInitScript(() => localStorage.setItem('vueui.locale', 'zh-CN'));
await p.setViewportSize({ width: 960, height: 900 });
await p.goto(`${NEW}/clusters/test-kafka/all-topics/${TOPIC}/settings`, { waitUntil: 'domcontentloaded', timeout: 20000 });
await p.waitForTimeout(2500);
await p.screenshot({ path: path.join(ART, 'new-topics-settings.png'), timeout: 20000 }).catch((e) => console.log('shot failed:', String(e).slice(0, 60)));
const newSettingsText = await p.locator('body').innerText().catch(() => '');
console.log('NEW settings:', {
  configs: /cleanup\.policy/i.test(newSettingsText),
  editBtn: /编辑设置/.test(newSettingsText),
});
await p.close().catch(() => {});

await browser.close();
console.log('done');
