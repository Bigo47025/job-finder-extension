const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../extension/lib/links.js');
const S = require('../../extension/lib/saved.js');

test('normalizes titles', () => {
  assert.equal(L.normalizeTitle('Senior Data Analyst (Remote) - Contract'), 'Senior Data Analyst');
  assert.equal(L.coreTitle('Sr. Software Engineer II'), 'Software Engineer');
});

test('related titles come from the local map and skip the title itself', () => {
  const r = L.relatedTitles('Senior Software Engineer');
  assert.ok(r.includes('Software Developer'));
  assert.ok(!r.map((x) => x.toLowerCase()).includes('software engineer'));
  assert.deepEqual(L.relatedTitles(''), []);
  assert.ok(L.relatedTitles('Warehouse Associate II').includes('Material Handler'));
});

test('builds board URLs with supported filters only', () => {
  const links = L.buildLinks({ title: 'Data Analyst', location: 'Denver, CO', remote: true, posted: '7d', boards: L.BOARDS.map((b) => b.id) });
  const by = Object.fromEntries(links.map((l) => [l.board, l]));
  assert.match(by.linkedin.url, /^https:\/\/www\.linkedin\.com\/jobs\/search\/\?keywords=Data\+Analyst/);
  assert.match(by.linkedin.url, /f_WT=2/);
  assert.match(by.linkedin.url, /f_TPR=r604800/);
  assert.match(by.indeed.url, /fromage=7/);
  assert.match(by.indeed.url, /l=Remote/);
  assert.match(by.ziprecruiter.url, /refine_by_location_type=only_remote/);
  assert.match(by.glassdoor.url, /fromAge=7/);
  assert.match(by.google.url, /ibp=htl;jobs/);
  assert.deepEqual(by.google.notes, ['date filter not supported']);
  assert.equal(by.wellfound.url, 'https://wellfound.com/role/r/data-analyst');
  assert.equal(by.remoteok.url, 'https://remoteok.com/remote-data-analyst-jobs');
  links.forEach((l) => assert.match(l.url, /^https:\/\//));
});

test('related titles add a group of links per title', () => {
  const links = L.buildLinks({ title: 'Cashier', related: ['Retail Associate'], boards: ['indeed', 'linkedin'] });
  assert.equal(links.length, 4);
  assert.equal(links.filter((l) => l.primary).length, 2);
});

test('CSV export matches the Job Application Tracker columns, escapes and guards formulas', () => {
  const j = S.makeSaved({ title: 'Analyst, "Data"', company: '=Evil Co', location: 'Remote', url: 'https://example.com/j/1' }, '2026-12-01T10:00:00Z');
  const csv = S.toCsv([j]);
  const [head, row] = csv.trim().split('\r\n');
  assert.equal(head, 'company,role,stage,priority,location,link,salaryMin,salaryMax,salaryPeriod,added,applied,interview,decision,followUp,contacts,notes');
  assert.ok(row.startsWith("'=Evil Co,\"Analyst, \"\"Data\"\"\",Wishlist,2,Remote,https://example.com/j/1,,,year,2026-12-01,"), row);
});

test('tracker file has the shape the tracker opens', () => {
  const j = S.makeSaved({ title: 'Cashier', company: 'Bluebird Home Goods', url: 'https://example.com/j/2' }, '2026-12-02T10:00:00Z');
  j.status = 'Applied';
  const f = S.toTrackerFile([j]);
  assert.equal(f.v, 1);
  assert.equal(f.jobs[0].stage, 'applied');
  assert.equal(f.jobs[0].role, 'Cashier');
  assert.equal(f.jobs[0].added, '2026-12-02');
  assert.deepEqual(f.jobs[0].history, [{ stage: 'applied', date: '2026-12-02' }]);
});
