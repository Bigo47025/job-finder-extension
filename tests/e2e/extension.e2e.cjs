// Loads the unpacked extension in Chrome and checks detection, the page badge and the panel links on local fixture pages.
// Usage: npm run build && node tests/e2e/extension.e2e.cjs   (CHROME_PATH overrides the browser)
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os');
const puppeteer = require('puppeteer-core');
const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) failures++; };

(async () => {
  // Test copy of the Chrome build that may read the local test server (the real build has no host access).
  const src = path.join(ROOT, 'build-chrome');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jf-e2e-'));
  fs.cpSync(src, dir, { recursive: true });
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  man.host_permissions = ['http://127.0.0.1/*'];
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(man));

  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, 'tests', 'fixtures', path.basename(req.url.split('?')[0]));
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': 'text/html' }); fs.createReadStream(f).pipe(res);
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true, pipe: true, enableExtensions: [dir],
    args: ['--no-sandbox', '--disable-gpu'],
  });
  const errors = [];
  try {
    const swTarget = await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().endsWith('background/background.js'), { timeout: 15000 });
    const sw = await swTarget.worker();
    const extId = new URL(swTarget.url()).host;
    ok(!!extId, 'extension loaded, id ' + extId);
    await sleep(800);

    // 1. Page with JobPosting data: automatic badge (granted host) + detection stored for the tab.
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base + '/jsonld-careers.html', { waitUntil: 'load' });
    await page.waitForSelector('#job-finder-badge-host', { timeout: 8000 }).catch(() => {});
    ok(!!(await page.$('#job-finder-badge-host')), 'badge button appears on a job posting');
    const tabId = await sw.evaluate(async (u) => (await chrome.tabs.query({ url: u + '/*' }))[0].id, base);
    await sleep(500);
    const badgeText = await sw.evaluate((id) => chrome.action.getBadgeText({ tabId: id }), tabId);
    ok(badgeText === 'JOB', 'toolbar badge says JOB (got "' + badgeText + '")');

    // 2. Toolbar-click path: same scan the click runs (scripting injection into the tab).
    const scanned = await sw.evaluate((id) => scan(id), tabId);
    ok(scanned.isJob && scanned.title === 'Senior Data Analyst' && scanned.remote === true, 'scan reads title and remote flag: ' + scanned.title + ' / ' + scanned.location);

    // 3. Panel for that tab: fields filled and links built.
    const panel = await browser.newPage();
    panel.on('pageerror', (e) => errors.push('panel: ' + e.message));
    panel.on('console', (m) => { if (m.type() === 'error') errors.push('panel console: ' + m.text()); });
    await panel.goto(`chrome-extension://${extId}/panel/panel.html?mode=window&tab=${tabId}`);
    await panel.waitForSelector('html[data-ready="1"]', { timeout: 8000 });
    ok((await panel.$eval('#title', (e) => e.value)) === 'Senior Data Analyst', 'panel shows detected title');
    ok(await panel.$eval('#remote', (e) => e.checked), 'panel remote filter is on');
    const hrefs = await panel.$$eval('#links a.link', (as) => as.map((a) => a.href));
    ok(hrefs.some((h) => h.startsWith('https://www.linkedin.com/jobs/search/?keywords=Senior+Data+Analyst')), 'LinkedIn search link built');
    ok(hrefs.some((h) => h.startsWith('https://www.indeed.com/jobs?q=Senior+Data+Analyst')), 'Indeed search link built');
    ok(hrefs.some((h) => /Business\+Intelligence\+Analyst|Reporting\+Analyst/.test(h)), 'related-title links built');
    await panel.click('input[name="posted"][value="24h"]');
    const after = await panel.$$eval('#links a.link', (as) => as.map((a) => a.href));
    ok(after.some((h) => /f_TPR=r86400/.test(h)), '24-hour filter changes LinkedIn link');

    // Save + CSV content
    await panel.click('#saveJob');
    await sleep(300);
    const saved = await sw.evaluate(async () => (await chrome.storage.local.get('saved')).saved);
    ok(saved && saved.length === 1 && saved[0].company === 'Lumen Ridge Labs', 'Save this job stores it locally');
    await panel.click('[data-tab="saved"]');
    ok((await panel.$$('#savedList .saved')).length === 1, 'saved list shows the job');

    // 4. Not a job page: no badge, no JOB badge.
    const p2 = await browser.newPage();
    await p2.goto(base + '/not-a-job.html', { waitUntil: 'load' });
    await sleep(1200);
    ok(!(await p2.$('#job-finder-badge-host')), 'no badge on a recipe page');

    // 5. Page-title fallback page.
    const p3 = await browser.newPage();
    await p3.goto(base + '/title-fallback.html', { waitUntil: 'load' });
    const t3 = await sw.evaluate(async (u) => (await chrome.tabs.query({ url: u + '/title-fallback.html' }))[0].id, base);
    const s3 = await sw.evaluate((id) => scan(id), t3);
    ok(s3.title === 'Forklift Operator' && s3.company === 'Cedar Valley Foods', 'title fallback: ' + s3.title + ' @ ' + s3.company);

    // Screenshots for the README (panel at side-panel size).
    if (process.env.SHOTS) {
      fs.mkdirSync(process.env.SHOTS, { recursive: true });
      await panel.setViewport({ width: 400, height: 900, deviceScaleFactor: 2 });
      await panel.click('[data-tab="find"]');
      await panel.click('input[name="posted"][value="7d"]');
      await sleep(300);
      await panel.screenshot({ path: path.join(process.env.SHOTS, 'panel.png') });
      await panel.click('[data-tab="saved"]');
      await panel.screenshot({ path: path.join(process.env.SHOTS, 'saved.png') });
      await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 2 });
      await page.screenshot({ path: path.join(process.env.SHOTS, 'badge.png') });
    }
    ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  } catch (e) {
    console.error(e); failures++;
  } finally {
    await browser.close(); server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(failures ? `\n${failures} check(s) failed` : '\nall e2e checks passed');
  process.exit(failures ? 1 : 0);
})();
