import { chromium } from 'playwright-core';
const base = 'http://192.168.31.175:8085';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const results = {};
const bodyText = (n=200) => page.locator('body').innerText().then(t => t.slice(0, n)).catch(() => null);

await page.goto(base + '/', { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(5000);
results.oldUi = { title: await page.title(), text: await bodyText(150) };
await page.screenshot({ path: 'artifacts/docker-old-ui.png' });

await page.goto(base + '/new-ui/', { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(5000);
results.newUi = { title: await page.title(), text: await bodyText(200) };
await page.screenshot({ path: 'artifacts/docker-new-ui.png' });

await page.goto(base + '/new-ui/clusters/test-kafka/brokers', { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(6000);
results.newUiBrokers = { title: await page.title(), text: await bodyText(300) };
await page.screenshot({ path: 'artifacts/docker-new-ui-brokers.png' });

await browser.close();
console.log(JSON.stringify(results, null, 2));
