import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage();
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE:', m.text().slice(0, 200)); });
for (const path of ['/clusters/test-kafka/acl', '/clusters/test-kafka/schemas', '/clusters/test-kafka/schemas/create-new']) {
  await page.goto('http://localhost:3001' + path, { waitUntil: 'networkidle' }).catch(e => console.log('goto-err', path));
  await page.waitForTimeout(2500);
  console.log('URL:', page.url(), '| PATH:', path);
  console.log('BODY:', (await page.locator('body').innerText()).slice(0, 260).replace(/\n+/g, ' | '));
}
await browser.close();
