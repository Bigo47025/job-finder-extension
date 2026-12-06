const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const { extractJob } = require('../../extension/content/extract.js');

const dir = path.join(__dirname, '..', 'fixtures');
const cases = JSON.parse(fs.readFileSync(path.join(dir, 'cases.json'), 'utf8'));

for (const c of cases) {
  test(`extracts ${c.file}`, () => {
    const dom = new JSDOM(fs.readFileSync(path.join(dir, c.file), 'utf8'), { url: c.url });
    const got = extractJob(dom.window.document, c.url);
    for (const [k, v] of Object.entries(c.expect)) assert.equal(got[k], v, `${c.file}: ${k}`);
    if (c.expect.isJob) assert.ok(got.confidence >= 0.5);
  });
}

test('ignores broken JSON-LD and falls back', () => {
  const html = '<title>Job Application for QA Engineer at Fernway</title><script type="application/ld+json">{not json</script><h1>QA Engineer</h1>';
  const dom = new JSDOM(html, { url: 'https://boards.greenhouse.io/fernway/jobs/1' });
  const got = extractJob(dom.window.document, dom.window.location.href);
  assert.equal(got.source, 'greenhouse');
  assert.equal(got.title, 'QA Engineer');
  assert.equal(got.company, 'Fernway');
});

test('does not touch the page', () => {
  const html = fs.readFileSync(path.join(dir, 'greenhouse.html'), 'utf8');
  const dom = new JSDOM(html, { url: cases[2].url });
  const before = dom.window.document.documentElement.outerHTML;
  extractJob(dom.window.document, cases[2].url);
  assert.equal(dom.window.document.documentElement.outerHTML, before);
});
