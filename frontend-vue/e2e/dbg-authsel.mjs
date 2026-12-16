// Debug: auth method select click failure — capture state at failure.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.addInitScript(() => localStorage.setItem('vueui.locale', 'en'));
await page.goto('http://localhost:3001/clusters/create-new-cluster', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1500);
await page.locator('.el-checkbox', { hasText: 'Configure Authentication' }).first().click();
await page.waitForTimeout(800);
const item = page.locator('.el-form-item', { hasText: 'Authentication method' });
console.log('item count:', await item.count());
const input = item.locator('input');
console.log('input count:', await input.count());
const box = await input.first().boundingBox();
console.log('input box:', JSON.stringify(box));
const visible = await input.first().isVisible();
console.log('input visible:', visible);
await page.screenshot({ path: 'e2e/artifacts/dbg-auth-select.png' });
// try clicking via wrapper instead
if (box) {
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(600);
  const opts = await page.locator('.el-select-dropdown__item').count();
  console.log('options after wrapper click:', opts);
}
await browser.close();
