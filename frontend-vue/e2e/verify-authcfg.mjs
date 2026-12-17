// Auth config form e2e: per-method field visibility, validation, real submit.
// Runs against the LOCAL backend (vite 3001 + bootRun 8080) — never 18086:
// restartWithConfig on the deployed container would replace its env-based config.
import { chromium } from 'playwright-core';

const BASE = process.env.VERIFY_BASE || 'http://localhost:3001';
const API = (process.env.VERIFY_API || 'http://localhost:8080').replace('localhost', '127.0.0.1');
const results = [];

async function check(id, name, fn) {
  const entry = { id, name, status: 'PASS', note: '' };
  try {
    const note = await fn();
    if (note) entry.note = String(note);
  } catch (e) {
    entry.status = 'FAIL';
    entry.note = e instanceof Error ? e.message.slice(0, 300) : String(e);
  }
  console.log(`[${entry.status}] ${id} — ${entry.note}`);
  results.push(entry);
}

const SCRAM_CLUSTER = 'e2e-scram-cluster';

// restartWithConfig bounces the app context — retry fetches across the restart window
async function fetchRetry(url, opts = {}, tries = 15) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, opts);
      if (r.ok || i === tries - 1) return r;
    } catch {
      // backend restarting
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error('fetchRetry exhausted');
}



const run = async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.addInitScript(() => localStorage.setItem('vueui.locale', 'en'));

  const openForm = async () => {
    await page.goto(`${BASE}/clusters/create-new-cluster`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    // enable the auth section
    await page.locator('.el-checkbox', { hasText: 'Configure Authentication' }).first().click();
    await page.locator('.el-form-item', { hasText: 'Authentication method' }).locator('.el-select__wrapper').waitFor({ state: 'visible', timeout: 10000 });
  };
  const selectMethod = async (method) => {
    const item = page.locator('.el-form-item', { hasText: 'Authentication method' });
    // EP select: the placeholder overlay intercepts input clicks — hit the wrapper
    await item.locator('.el-select__wrapper').click();
    await page.waitForTimeout(300);
    await page.locator(`.el-select-dropdown__item:has-text("${method}")`).first().click();
    await page.waitForTimeout(400);
  };
  const visibleCount = async (label) =>
    page.locator('.el-form-item', { hasText: label }).count();

  await check('AU-1', 'auth section hidden until Configure Authentication toggled', async () => {
    await page.goto(`${BASE}/clusters/create-new-cluster`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    if ((await visibleCount('Authentication method')) !== 0) {
      throw new Error('method select visible before toggle');
    }
    await openForm();
    return 'toggle gates the section';
  });

  await check('AU-2', 'SASL/JAAS shows jaas config + mechanism, required', async () => {
    await openForm();
    await selectMethod('SASL/JAAS');
    if ((await visibleCount('sasl.jaas.config')) !== 1) throw new Error('sasl.jaas.config missing');
    if ((await visibleCount('sasl.mechanism')) !== 1) throw new Error('sasl.mechanism missing');
    // empty submit -> required error on jaas config
    await page.locator('.el-button', { hasText: 'Add cluster' }).click();
    await page.waitForTimeout(600);
    const err = await page.locator('.el-form-item__error').allInnerTexts();
    if (!err.some((e) => /required/i.test(e))) throw new Error(`no required error: ${err.join('|')}`);
    return 'fields + required validation';
  });

  await check('AU-3', 'GSSAPI fields (kerberos/store key/keytab/principal)', async () => {
    await openForm();
    await selectMethod('SASL/GSSAPI');
    if ((await visibleCount('Kerberos service name')) !== 1) throw new Error('kerberos missing');
    if ((await visibleCount('Store Key')) !== 1) throw new Error('store key missing');
    if ((await visibleCount('Key Tab (optional)')) !== 1) throw new Error('keytab missing');
    if ((await visibleCount('Principal')) !== 1) throw new Error('principal missing');
    return '4 fields rendered';
  });

  await check('AU-4', 'OAUTHBEARER shows claim_sub field', async () => {
    await openForm();
    await selectMethod('SASL/OAUTHBEARER');
    if ((await visibleCount('Unsecured Login String Claim_sub')) !== 1) throw new Error('claim_sub missing');
    return 'claim_sub rendered';
  });

  await check('AU-5', 'SCRAM-256: credentials gated by Secured-with-auth checkbox', async () => {
    await openForm();
    await selectMethod('SASL/SCRAM-256');
    if ((await visibleCount('Secured with auth?')) !== 1) throw new Error('checkbox missing');
    const credRow = () => page.locator('.auth-credentials-row');
    if ((await credRow().count()) !== 0) throw new Error('credentials visible before checkbox');
    await page.locator('.el-form-item', { hasText: 'Secured with auth?' }).locator('.el-checkbox').click();
    await credRow().waitFor({ state: 'visible', timeout: 5000 });
    if ((await credRow().locator('.el-form-item').count()) !== 2) throw new Error('username/password missing after checkbox');
    return 'checkbox gates credentials';
  });

  await check('AU-6', 'Delegation tokens hides security protocol; AWS IAM shows 4 fields', async () => {
    await openForm();
    await selectMethod('Delegation tokens');
    if ((await visibleCount('Security Protocol')) !== 0) throw new Error('security protocol visible for delegation tokens');
    if ((await visibleCount('Token Id')) !== 1) throw new Error('tokenId missing');
    await openForm();
    await selectMethod('SASL/AWS IAM');
    for (const label of ['AWS Profile Name', 'AWS Role Arn', 'AWS Role Session Name', 'AWS STS Region']) {
      if ((await visibleCount(label)) !== 1) throw new Error(`${label} missing`);
    }
    await openForm();
    await selectMethod('SASL/Azure Entra');
    if ((await visibleCount('Security Protocol')) !== 1) throw new Error('azure should keep security protocol');
    return 'visibility rules match legacy';
  });

  await check('AU-7', 'mTLS hides security protocol, shows keystore', async () => {
    await openForm();
    await selectMethod('mTLS');
    if ((await visibleCount('Security Protocol')) !== 0) throw new Error('security protocol visible for mTLS');
    if ((await visibleCount('Keystore Location')) !== 1) throw new Error('keystore location missing');
    return 'mTLS fields';
  });

  await check('AU-8', 'real submit: SASL/SCRAM-256 cluster via dynamic config', async () => {
    await openForm();
    await selectMethod('SASL/SCRAM-256');
    await page.locator('.el-form-item', { hasText: 'Secured with auth?' }).locator('.el-checkbox').click();
    const nameInput = page.locator('.el-form-item', { hasText: 'Cluster name' }).locator('input');
    await nameInput.fill(SCRAM_CLUSTER);
    const hostInput = page.locator('.bootstrap-server-row__host input, .bootstrap-server-row input').first();
    await hostInput.fill('scram-broker.example:9093');
    // host/port are split inputs in the new form
    const portInput = page.locator('.bootstrap-server-row__port input, .bootstrap-server-row input').nth(1);
    await portInput.fill('9093');
    await page.locator('.auth-credentials-row .el-form-item', { hasText: 'Username' }).locator('input').fill('scram-user');
    await page.locator('.auth-credentials-row .el-form-item', { hasText: 'Password' }).locator('input').fill('scram-pass');
    await page.locator('.el-button', { hasText: 'Add cluster' }).click();
    // app restarts context; wait for dashboard
    await page.waitForURL('**/', { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(4000);
    const body = await page.locator('body').innerText();
    if (!body.includes(SCRAM_CLUSTER)) throw new Error('cluster missing from list after submit');
    return 'SCRAM cluster appears in list';
  });

  await check('AU-9', 'API: stored properties carry SCRAM mechanism + jaas config', async () => {
    const resp = await fetch(`${API}/api/config`);
    const cfg = await resp.json();
    const clusters = cfg?.properties?.kafka?.clusters || [];
    const found = clusters.find((c) => c.name === SCRAM_CLUSTER);
    if (!found) throw new Error('scram cluster not in config');
    const props = found.properties || {};
    if (props['sasl.mechanism'] !== 'SCRAM-SHA-256') {
      throw new Error(`mechanism: ${props['sasl.mechanism']}`);
    }
    if (!/ScramLoginModule\s+required.*username="scram-user"/.test(props['sasl.jaas.config'] || '')) {
      throw new Error(`jaas config: ${props['sasl.jaas.config']}`);
    }
    if (props['security.protocol'] !== 'SASL_SSL' && props['security.protocol'] !== 'SASL_PLAINTEXT') {
      throw new Error(`security.protocol: ${props['security.protocol']}`);
    }
    return `mechanism=${props['sasl.mechanism']}, protocol=${props['security.protocol']}`;
  });

  await check('AU-10', 'cleanup: remove scram cluster from config', async () => {
    const resp = await fetchRetry(`${API}/api/config`);
    const cfg = await resp.json();
    const clusters = (cfg?.properties?.kafka?.clusters || []).filter((c) => c.name !== SCRAM_CLUSTER);
    const newConfig = { ...cfg, properties: { ...cfg.properties, kafka: { clusters } } };
    // restartWithConfig: PUT /api/config with { config } (same as the UI save path)
    const del = await fetchRetry(`${API}/api/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: newConfig }),
    });
    if (!del.ok) throw new Error(`cleanup failed: ${del.status} ${await del.text()}`);
    // the restart window may serve the old config on the first GETs; poll
    // until the scram cluster is gone (or fail loudly after the window)
    let names = [];
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      try {
        const checkResp = await fetch(`${API}/api/config`);
        if (!checkResp.ok) continue;
        const after = await checkResp.json();
        names = (after?.properties?.kafka?.clusters || []).map((c) => c.name);
        if (!names.includes(SCRAM_CLUSTER)) break;
      } catch {
        // still restarting
      }
    }
    if (names.includes(SCRAM_CLUSTER)) throw new Error('scram cluster still present');
    if (!names.includes('test-kafka')) throw new Error('test-kafka lost during cleanup!');
    return `clusters now: ${names.join(', ')}`;
  });

  await browser.close();
  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nauth: ${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
};

run().catch((e) => {
  console.error('fatal', e);
  process.exit(1);
});
