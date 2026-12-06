// Loads the Firefox build in real Firefox (WebDriver BiDi) and checks detection, the page badge, the panel links and saving.
// Usage: npm run build && node tests/e2e/firefox.e2e.cjs   (FIREFOX_PATH overrides the browser)
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os');
const puppeteer = require('puppeteer-core');
const ROOT = path.join(__dirname, '..', '..');
const UUID = '6f1c2b9e-0d4a-4c1e-9a77-3b5f0e2d8c41';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) failures++; };

(async () => {
  // Test copy of the Firefox build that may read the local test server (the real build has no host access).
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jf-ff-'));
  fs.cpSync(path.join(ROOT, 'build-firefox'), dir, { recursive: true });
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const extId = man.browser_specific_settings.gecko.id;
  man.host_permissions = ['http://127.0.0.1/*'];
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(man));
  // WebDriver BiDi may not navigate to moz-extension:// URLs, so the test copy opens its own panel tab on start.
  fs.appendFileSync(path.join(dir, 'background', 'background.js'), "\n;ext.tabs.create({ url: ext.runtime.getURL('panel/panel.html?test=1') });\n");

  const server = http.createServer((req, res) => {
    const name = path.basename(req.url.split('?')[0]);
    const f = name === 'demo-job.html' ? path.join(ROOT, 'demo-job.html') : path.join(ROOT, 'tests', 'fixtures', name);
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': 'text/html' }); fs.createReadStream(f).pipe(res);
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  const browser = await puppeteer.launch({
    browser: 'firefox', executablePath: process.env.FIREFOX_PATH || '/usr/bin/firefox-esr', headless: true,
    extraPrefsFirefox: {
      'extensions.webextensions.uuids': JSON.stringify({ [extId]: UUID }),
      'extensions.originControls.grantByDefault': true,
    },
  });
  const errors = [];
  try {
    const version = await browser.version();
    console.log('browser:', version);
    const installed = await browser.installExtension(dir);
    const instId = typeof installed === 'string' ? installed : (installed && (installed.id || installed.extension)) || JSON.stringify(installed);
    ok(instId === extId, 'extension installed in Firefox as ' + instId);
    await sleep(1500);
    const extBase = `moz-extension://${UUID}`;

    // Helper page inside the extension to drive browser.* APIs.
    const findPage = async (pred) => { for (let i = 0; i < 50; i++) { for (const p of await browser.pages()) { const u = await p.evaluate(() => location.href).catch(() => ''); if (pred(u)) return p; } await sleep(200); } return null; };
    const helper = await findPage((u) => u.startsWith(extBase + '/panel/panel.html?test=1'));
    ok(!!helper, 'extension page opened at ' + extBase);
    helper.on('pageerror', (e) => errors.push('helper: ' + e.message));
    await helper.waitForSelector('html[data-ready="1"]', { timeout: 10000 });
    const apis = await helper.evaluate(() => ({
      sidebar: !!(browser.sidebarAction && browser.sidebarAction.open), session: !!browser.storage.session,
      scripting: !!browser.scripting.executeScript, register: !!browser.scripting.registerContentScripts,
      origins: null,
    }));
    ok(apis.sidebar && apis.session && apis.scripting && apis.register, 'Firefox exposes sidebarAction, storage.session and scripting');
    const perms = await helper.evaluate(() => browser.permissions.getAll());
    ok((perms.origins || []).includes('http://127.0.0.1/*'), 'test host permission granted: ' + JSON.stringify(perms.origins));

    // 1. Sample job page: automatic badge + toolbar badge.
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push('page: ' + e.message));
    await page.goto(base + '/demo-job.html', { waitUntil: 'load' });
    await page.waitForSelector('#job-finder-badge-host', { timeout: 8000 }).catch(() => {});
    ok(!!(await page.$('#job-finder-badge-host')), 'badge button appears on the sample job page');
    const tabId = await helper.evaluate(async (u) => (await browser.tabs.query({})).find((t) => t.url === u + '/demo-job.html').id, base);
    await sleep(500);
    const badgeText = await helper.evaluate((id) => browser.action.getBadgeText({ tabId: id }), tabId);
    ok(badgeText === 'JOB', 'toolbar badge says JOB (got "' + badgeText + '")');

    // 2. Toolbar-click path: the background scan (scripting injection into the tab).
    const scanned = await helper.evaluate((id) => browser.runtime.sendMessage({ type: 'scan', tabId: id }), tabId);
    ok(scanned && scanned.isJob && scanned.title === 'Senior Data Analyst', 'background scan reads the job: ' + (scanned && scanned.title) + ' / ' + (scanned && scanned.location));

    // 3. Panel for that tab.
    const panel = helper;
    panel.on('console', (m) => { if (m.type() === 'error') errors.push('panel console: ' + m.text()); });
    await panel.evaluate((u) => { location.href = u; }, `${extBase}/panel/panel.html?mode=window&tab=${tabId}`);
    await sleep(800);
    await panel.waitForSelector('html[data-ready="1"]', { timeout: 10000 });
    ok(/mode=window/.test(await panel.evaluate(() => location.href)), 'panel reloaded for the job tab');
    ok((await panel.$eval('#title', (e) => e.value)) === 'Senior Data Analyst', 'panel shows detected title');
    ok((await panel.$eval('#location', (e) => e.value)).includes('Denver'), 'panel shows detected location');
    const hrefs = await panel.$$eval('#links a.link', (as) => as.map((a) => a.href));
    ok(hrefs.length >= 10, hrefs.length + ' job-board links built');
    ok(hrefs.some((h) => h.startsWith('https://www.linkedin.com/jobs/search/?keywords=Senior+Data+Analyst')), 'LinkedIn search link built');
    ok(hrefs.some((h) => h.startsWith('https://www.indeed.com/jobs?q=Senior+Data+Analyst')), 'Indeed search link built');
    await panel.click('input[name="posted"][value="24h"]');
    const after = await panel.$$eval('#links a.link', (as) => as.map((a) => a.href));
    ok(after.some((h) => /f_TPR=r86400/.test(h)), '24-hour filter changes LinkedIn link');
    await panel.click('#rescan');
    await sleep(600);
    ok((await panel.$eval('#title', (e) => e.value)) === 'Senior Data Analyst', '"Scan this page again" works');

    // Save
    await panel.click('#saveJob');
    await sleep(400);
    const saved = await panel.evaluate(async () => (await browser.storage.local.get('saved')).saved);
    ok(saved && saved.length === 1 && saved[0].company === 'Northwind Outfitters', 'Save this job stores it in Firefox storage');
    await panel.click('[data-tab="saved"]');
    ok((await panel.$$('#savedList .saved')).length === 1, 'saved list shows the job');

    // 4. Not a job page.
    const p2 = await browser.newPage();
    await p2.goto(base + '/not-a-job.html', { waitUntil: 'load' });
    await sleep(1200);
    ok(!(await p2.$('#job-finder-badge-host')), 'no badge on a recipe page');

    // 5. Open-in-tabs message (capped).
    const before = (await browser.pages()).length;
    const opened = await panel.evaluate(() => browser.runtime.sendMessage({ type: 'openTabs', urls: ['https://example.com/a', 'https://example.com/b'] }));
    ok(opened && opened.opened === 2, 'open-in-tabs opens the links in Firefox');
    await sleep(500);
    ok((await browser.pages()).length >= before + 2, 'two new tabs exist');

    if (process.env.SHOTS) {
      fs.mkdirSync(process.env.SHOTS, { recursive: true });
      await panel.setViewport({ width: 400, height: 900 });
      await panel.click('[data-tab="find"]');
      await panel.screenshot({ path: path.join(process.env.SHOTS, 'firefox-panel.png') });
    }
    ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  } catch (e) {
    console.error(e); failures++;
  } finally {
    await browser.close(); server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(failures ? `\n${failures} check(s) failed` : '\nall Firefox e2e checks passed');
  process.exit(failures ? 1 : 0);
})();
