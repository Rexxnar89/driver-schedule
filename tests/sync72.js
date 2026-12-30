// node tests/sync72.js — ds-card-edit.js must match the inlined copy in index.html
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const js = fs.readFileSync(path.join(root, 'ds-card-edit.js'), 'utf8').trim();
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const meta = (html.match(/name="ds-ver" content="([^"]+)"/) || [])[1];
const sw = (fs.readFileSync(path.join(root, 'sw.js'), 'utf8').match(/VER='([^']+)'/) || [])[1];
let bad = 0;
const ok = (n, p) => { console.log(n, p ? 'ok' : 'FAIL'); if (!p) bad++; };
ok('ds-ver matches sw.js VER', meta && meta === sw);
ok('version is 2026-12-30.72', meta === '2026-12-30.72');
ok('index.html inlines ds-card-edit.js', html.includes(js));
ok('AGENTS.md states the no-jump rule', /must stay stationary/.test(fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8')));
ok('always-applied no-jump rule exists', fs.existsSync(path.join(root, '.cursor/rules/no-jump.mdc')));
console.log(bad ? 'SYNC72 FAIL' : 'SYNC72 PASS');
process.exit(bad ? 1 : 0);
