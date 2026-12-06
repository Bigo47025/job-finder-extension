// node scripts/screenshots.cjs -> docs/hero-plain.png and docs/screenshots/*.png (loads the real extension in Chrome)
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os');
const puppeteer = require('puppeteer-core');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jf-shots-'));
  fs.cpSync(path.join(ROOT, 'build-chrome'), dir, { recursive: true });
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  man.host_permissions = ['http://127.0.0.1/*'];
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(man));
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, path.normalize(decodeURIComponent(req.url.split('?')[0])));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.svg') ? 'image/svg+xml' : 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, pipe: true, enableExtensions: [dir], args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'] });
  const swT = await browser.waitForTarget((t) => t.type() === 'service_worker', { timeout: 15000 });
  const sw = await swT.worker(); const id = new URL(swT.url()).host;
  await sleep(600);
  fs.mkdirSync(path.join(OUT, 'screenshots'), { recursive: true });

  const page = await browser.newPage();
  await page.setViewport({ width: 880, height: 800, deviceScaleFactor: 2 });
  await page.goto(base + '/demo-job.html', { waitUntil: 'load' });
  await page.waitForSelector('#job-finder-badge-host', { timeout: 8000 });
  await sleep(300);
  const pageShot = path.join(os.tmpdir(), 'jf-page.png');
  await page.screenshot({ path: pageShot });
  await page.setViewport({ width: 1100, height: 700, deviceScaleFactor: 2 });
  await sleep(200);
  await page.screenshot({ path: path.join(OUT, 'screenshots', 'badge.png') });
  const tabId = await sw.evaluate(async (u) => (await chrome.tabs.query({ url: u + '/demo-job.html' }))[0].id, base);
  await sw.evaluate((t) => scan(t), tabId);

  const panel = await browser.newPage();
  await panel.setViewport({ width: 400, height: 800, deviceScaleFactor: 2 });
  await panel.goto(`chrome-extension://${id}/panel/panel.html?mode=window&tab=${tabId}`);
  await panel.waitForSelector('html[data-ready="1"]');
  await panel.click('input[name="posted"][value="7d"]');
  await sleep(300);
  const panelShot = path.join(os.tmpdir(), 'jf-panel.png');
  await panel.screenshot({ path: panelShot });
  await panel.setViewport({ width: 400, height: 900, deviceScaleFactor: 2 });
  await panel.screenshot({ path: path.join(OUT, 'screenshots', 'panel.png') });
  // saved list with a few made-up jobs
  await sw.evaluate(async () => {
    const now = Date.now();
    await chrome.storage.local.set({ saved: [
      { id: 'a', title: 'Senior Data Analyst', company: 'Northwind Outfitters', location: 'Denver, CO', url: 'https://example.com/jobs/1', source: 'job posting data', status: 'Applied', notes: 'Referral from a former teammate', savedAt: new Date(now).toISOString() },
      { id: 'b', title: 'Business Intelligence Analyst', company: 'Lumen Ridge Labs', location: 'Remote', url: 'https://example.com/jobs/2', source: 'Greenhouse page', status: 'Wishlist', notes: '', savedAt: new Date(now - 864e5).toISOString() },
      { id: 'c', title: 'Reporting Analyst', company: 'Harborview Health', location: 'Aurora, CO', url: 'https://example.com/jobs/3', source: 'Workday page', status: 'Interview', notes: 'Phone screen Tuesday', savedAt: new Date(now - 2 * 864e5).toISOString() },
    ] });
  });
  await panel.reload(); await panel.waitForSelector('html[data-ready="1"]');
  await panel.click('[data-tab="saved"]'); await sleep(200);
  await panel.screenshot({ path: path.join(OUT, 'screenshots', 'saved.png') });
  await panel.click('[data-tab="settings"]'); await sleep(200);
  await panel.screenshot({ path: path.join(OUT, 'screenshots', 'settings.png') });

  // composite: browser window with the page and the side panel
  const b64 = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  const comp = await browser.newPage();
  await comp.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  await comp.setContent(`<html><body style="margin:0;display:flex;width:1280px;height:800px;overflow:hidden;background:#fff">
    <img src="${b64(pageShot)}" style="width:880px;height:800px;display:block">
    <div style="width:1px;background:#cbd5e1"></div>
    <img src="${b64(panelShot)}" style="width:399px;height:800px;display:block;object-fit:cover;object-position:left top"></body></html>`, { waitUntil: 'load' });
  await comp.screenshot({ path: path.join(OUT, 'hero-plain.png') });
  await browser.close(); server.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('screenshots done');
})();
