// Loads the real extension in Chromium against the mock portal.  NODE_PATH=<playwright> node tests/e2e.js
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const mock = require('./mock.js'), ZS = require('../lib/remarks.js');
(async () => {
  const srv = await mock.start(), base = `http://127.0.0.1:${srv.address().port}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zs-')); fs.cpSync(path.join(__dirname, '..'), dir, { recursive: true, filter: (f) => !/\.git|tests/.test(f) });
  const m = JSON.parse(fs.readFileSync(dir + '/manifest.json')); m.host_permissions = ['http://127.0.0.1/*', 'https://api.github.com/*']; m.content_scripts[0].matches = ['http://127.0.0.1/Assessment/*']; fs.writeFileSync(dir + '/manifest.json', JSON.stringify(m));
  const pj = dir + '/panel/panel.js'; fs.writeFileSync(pj, fs.readFileSync(pj, 'utf8').replace("'https://loginzed.msme.gov.in'", `'${base}'`)
    .replace('(await chrome.tabs.query({ active: true, currentWindow: true }))[0]', "(await chrome.tabs.query({})).find((t) => String(t.url).startsWith(HOST))"));
  const ctx = await chromium.launchPersistentContext('', { headless: true, channel: 'chromium', args: ['--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', `--disable-extensions-except=${dir}`, `--load-extension=${dir}`], viewport: { width: 400, height: 760 } });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker'), id = sw.url().split('/')[2];
  const portal = await ctx.newPage(), P = await ctx.newPage(); const errs = []; P.on('pageerror', (e) => errs.push(e.message)); portal.on('pageerror', (e) => errs.push(e.message));
  const shot = (n) => process.env.SHOTS && P.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
  const hint = (re) => P.waitForFunction((s) => new RegExp(s).test(document.querySelector('#hint').textContent), re.source, { timeout: 20000 });
  // Bronze is refused
  await portal.goto(base + '/Assessment/DaDetails?zedId=ZEDMSME3&Certification=Bronze'); await P.goto(`chrome-extension://${id}/panel/panel.html`);
  await hint(/Bronze case/); assert(!(await P.isVisible('#go')));
  // one Silver case: button locked until the assessor confirms; an unticked clause is left alone
  await portal.goto(base + '/Assessment/DaDetails?zedId=ZEDMSME1&Certification=Silver'); await hint(/UNIT 1/);
  assert(await P.isDisabled('#go')); assert.equal(mock.saves.length, 0);
  await shot('case'); await P.click('#pick summary'); await P.uncheck('#clauses input[value="12.3"]'); await P.check('#ok'); assert(!(await P.isDisabled('#go')));
  let t0 = Date.now(); await P.evaluate((t) => { window.T = []; new MutationObserver(() => window.T.push([Date.now() - t, document.querySelector('#status').textContent])).observe(document.querySelector('#status'), { childList: true, characterData: true, subtree: true }); }, t0); await P.click('#go'); await P.waitForTimeout(3000); await shot('running');
  await P.waitForFunction(() => /^Finished/.test(document.querySelector('#status').textContent), null, { timeout: 240000 });
  console.log('one case took', Math.round((Date.now() - t0) / 1000), 's'); await shot('done'); if (process.env.TIMES) console.log((await P.evaluate(() => window.T)).map((x) => x.join(' ')).join('\n'));
  const s1 = mock.saves.filter((x) => x.id === 'ZEDMSME1'), by = Object.fromEntries(s1.map((x) => [x.code, x]));
  const expect = Object.keys(ZS.remarks).filter((k) => /^\d/.test(k) && !['1.2', '1.3', '7.2', '9.4', '12.3'].includes(k));
  expect.forEach((k) => { assert(by[k], 'not filled ' + k); assert.equal(by[k].t, ZS.remarks[k]); assert.equal(by[k].y, true); });
  assert.equal(s1.length, expect.length + 3); assert.equal(by.ValidateSiteExterior.t, ZS.remarks.SITE); assert.equal(s1.filter((x) => x.code === 'ProductForm').length, 2);
  const rep = await P.textContent('#report'); console.log(rep);
  ['7.2: no document', '9.4: could not confirm', '12.3: left out', '1.3: already answered No', '20.9: left out'].forEach((x) => assert(rep.includes(x), x)); assert(!rep.includes('Final remark'));
  assert.equal(await portal.$$eval('input[ng-model][value="No"]', (a) => a.every((x) => x.checked)), true);
  assert.equal(await P.isChecked('#ok'), false);
  // list: only accepted Silver cases, only ticked ones are filled; Stop works
  await portal.goto(base + '/Assessment/DaVerification'); await hint(/Tick only/); assert.equal(await P.locator('#cases input').count(), 2); assert(await P.isDisabled('#go')); await shot('list');
  await P.locator('#cases input').nth(1).check(); await P.click('#go');
  await P.waitForFunction(() => /Filling (1\.[23]|2\.\d)/.test(document.querySelector('#status').textContent), null, { timeout: 60000 }); await P.click('#stop');
  await P.waitForFunction(() => /^Finished/.test(document.querySelector('#status').textContent), null, { timeout: 60000 });
  const s2 = mock.saves.slice(s1.length); assert(s2.length > 0 && s2.length < 20 && s2.every((x) => x.id === 'ZEDMSME2')); assert((await P.textContent('#report')).includes('you pressed Stop'));
  // edited remark is kept
  await P.click('details.card summary'); await P.click('#alt31'); await P.reload(); await P.waitForTimeout(500);
  assert((await P.$$eval('#edit textarea', (a) => a.map((x) => x.value))).includes(ZS.alt31));
  assert.deepEqual(mock.finals, []); assert.deepEqual(errs, []); console.log('ALL PASS'); await ctx.close(); srv.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
