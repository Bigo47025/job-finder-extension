// node scripts/build.cjs -> build-chrome/, build-firefox/ and release/*.zip
const fs = require('fs'), path = require('path'), { ZipArchive } = require('archiver');
const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'extension');
const base = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
const ff = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.firefox.json'), 'utf8'));
const version = base.version;

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from)) {
    if (f.startsWith('manifest')) continue;
    const s = path.join(from, f), d = path.join(to, f);
    fs.statSync(s).isDirectory() ? copyDir(s, d) : fs.copyFileSync(s, d);
  }
}

function build(name, manifest) {
  const out = path.join(ROOT, 'build-' + name);
  fs.rmSync(out, { recursive: true, force: true });
  copyDir(SRC, out);
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  fs.mkdirSync(path.join(ROOT, 'release'), { recursive: true });
  const zip = path.join(ROOT, 'release', `job-finder-${name}-v${version}.zip`);
  fs.rmSync(zip, { force: true });
  const a = new ZipArchive({ zlib: { level: 9 } });
  a.pipe(fs.createWriteStream(zip));
  a.directory(out, false, (entry) => Object.assign(entry, { date: new Date('2026-12-06T00:00:00Z') }));
  return a.finalize().then(() => console.log('built', path.relative(ROOT, zip)));
}

build('chrome', base);
const fx = JSON.parse(JSON.stringify(base));
(ff.remove || []).forEach((k) => delete fx[k]);
for (const [k, v] of Object.entries(ff)) if (!['remove', '_comment'].includes(k)) fx[k] = v;
build('firefox', fx);
