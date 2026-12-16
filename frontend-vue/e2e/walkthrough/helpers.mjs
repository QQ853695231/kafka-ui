// Paired old-vs-new UI walkthrough runner (Chrome CDP, headed, visible to Devil).
// Usage: node e2e/walkthrough/run.mjs <stage>   stage: dashboard|brokers|topics|...
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const OLD = 'http://192.168.31.175:18086';
const NEW = 'http://192.168.31.175:18086/new-ui';
const CLUSTER = 'test-kafka';
const ART = path.resolve('e2e/artifacts');
const LOG = path.resolve('docs/parity-walkthrough.md');

let rowIndex = null;

export async function connect() {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222', { slowMo: 250 });
  const ctx = browser.contexts()[0] || (await browser.newContext());
  const oldPage = await ctx.newPage();
  const newPage = await ctx.newPage();
  await newPage.addInitScript(() => localStorage.setItem('vueui.locale', 'zh-CN'));
  // size the two windows side by side (viewport per page)
  await oldPage.setViewportSize({ width: 960, height: 900 });
  await newPage.setViewportSize({ width: 960, height: 900 });
  // pages must be closed explicitly — CDP sessions never garbage-collect them
  const done = async () => {
    await oldPage.close().catch(() => {});
    await newPage.close().catch(() => {});
  };
  return { browser, oldPage, newPage, done };
}

export async function shotPair(tag, oldPage, newPage, note = '') {
  fs.mkdirSync(ART, { recursive: true });
  try {
    await oldPage.screenshot({ path: path.join(ART, `old-${tag}.png`), timeout: 20000 });
    await newPage.screenshot({ path: path.join(ART, `new-${tag}.png`), timeout: 20000 });
  } catch {
    // screenshot failures do not fail the pair
  }
  return `old-${tag}.png / new-${tag}.png`;
}

// old UI boots intermittently (~50% at 132-char shell); retry like a human F5
export async function oldNav(page, url, markerLen = 400, attempts = 4) {
  for (let i = 0; i < attempts; i++) {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 }).catch(() => {});
    for (let w = 0; w < 12; w++) {
      await new Promise((r) => setTimeout(r, 1000));
      const t = await page.locator('body').innerText().catch(() => '');
      if (t.length > markerLen) return t;
    }
  }
  return page.locator('body').innerText().catch(() => '');
}

// old UI first paint is slow (JS compile on cold profile); poll for content
export async function waitOldRender(page, marker, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const t = await page.locator('body').innerText().catch(() => '');
    if (t.includes(marker)) return true;
    await new Promise((r) => setTimeout(r, 800));
  }
  return false;
}

export async function logRow({ feature, oldPath, verdict, evidence, fix = '' }) {
  if (rowIndex === null) {
    const text = fs.readFileSync(LOG, 'utf8');
    const rows = [...text.matchAll(/^\| (\d+) \|/gm)].map((m) => Number(m[1]));
    rowIndex = rows.length ? Math.max(...rows) : 0;
  }
  rowIndex += 1;
  const line = `| ${rowIndex} | ${feature} | ${oldPath} | ${verdict} | ${evidence} | ${fix} |\n`;
  fs.appendFileSync(LOG, line);
  console.log(`[${verdict.slice(0, 1)}] #${rowIndex} ${feature} → ${verdict}`);
}

export async function textOf(page) {
  return page.locator('body').innerText().catch(() => '');
}

export const C = { OLD, NEW, CLUSTER };
