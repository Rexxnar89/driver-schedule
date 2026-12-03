// node tests/sheet-wait68.js — sheet-sync waitFor_ (v68). No network, no sheet writes, never loads SECRET lines.
const fs=require('fs');
const src=fs.readFileSync(__dirname+'/../sheet-sync.gs','utf8').split(/\n/).filter(l=>!/secret/i.test(l)).join('\n');
const m=src.match(/function waitFor_\([^]*?\n\}/);
if(!m){console.log('SHEETWAIT68 FAIL missing waitFor_');process.exit(1)}
eval('var WAIT=12.5;'+m[0]);
let ok=true;
const T=(d,want,label)=>{const g=waitFor_(d);const p=g===want;ok=ok&&p;console.log((label||String(d)).padEnd(36),g,'expected',want,p?'ok':'FAIL')};
T('2026-11-30T09:00:00-05:00',12.5,'Nov 30 9am ET');
T('2026-12-01T12:30:00-05:00',12.5,'Dec 1 12:30 PM ET');
T('2026-12-01T12:59:00-05:00',12.5,'Dec 1 12:59 PM ET');
T('2026-12-01T13:00:00-05:00',15,'Dec 1 1:00 PM ET');
T('2026-12-01T18:00:00Z',15,'Dec 1 18:00 UTC (=1pm ET)');
T('2026-12-03T09:00:00-05:00',15,'Dec 3 9am ET');
T('2026-12-01',12.5,'date-only Dec 1 (no time → $12.50)');
T(new Date('2026-12-01T13:00:00-05:00'),15,'Date object 1pm ET');
const wr=waitFor_('2026-12-01T13:00:00-05:00');
const ch=Math.round((2*wr+1e-9)*100)/100;
ok=ok&&ch===30;console.log('2h at 1pm formula',ch,'expected 30',ch===30?'ok':'FAIL');
const ch2=Math.round((2*waitFor_('2026-12-01T12:30:00-05:00')+1e-9)*100)/100;
ok=ok&&ch2===25;console.log('2h at 12:30 formula',ch2,'expected 25',ch2===25?'ok':'FAIL');
console.log(ok?'SHEETWAIT68 PASS':'SHEETWAIT68 FAIL');
process.exit(ok?0:1);
