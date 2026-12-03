// node tests/wait68.js — v68b: wait time $15/h for jobs starting Dec 3 2026 12:00 AM ET or later; earlier jobs keep $12.50 (Jeffrey Dec 3 9:29am: start it for today)
const fs=require('fs');const src=[...fs.readFileSync(__dirname+'/../index.html','utf8').matchAll(/<script(?: type="text\/x-ds")?>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n');
const pick=n=>{const m=src.match(new RegExp('function '+n+'\\([^]*?\\n'));if(!m)throw 'missing '+n;return m[0]};
const ws=src.match(/CFG\.waits=(\[[^\]]*\]);/);if(!ws){console.log('WAIT68 FAIL no CFG.waits');process.exit(1)}
const env=`var R2=x=>Math.round((x+1e-9)*100)/100;var CFG={mpg:12,wait:12.5,wear:0.2,rates:[{from:'2000-01-01',rate:1.30}]};CFG.waits=${ws[1]};function ymd(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};function gasFor(){return{gas:0,date:'',exact:1}};`;
eval(env+pick('rateFor')+pick('calc')+pick('calcTxt'));
let ok=true;const T=(when,wh,want)=>{const c=calc(40,new Date(when),wh);const p=c.wait===want;ok=ok&&p;console.log(when.padEnd(28),'wait',wh,'h →',c.wait,'expected',want,p?'ok':'FAIL')};
T('2026-12-02T23:59:00-05:00',2,25);
T('2026-12-03T00:00:00-05:00',2,30);
T('2026-12-03T13:00:00-05:00',2,30);
T('2026-12-01T13:00:00-05:00',2,25);
T('2026-12-02T09:00:00-05:00',2,25);
const c0=calc(40,new Date('2026-12-03T00:00:00-05:00'),'');ok=ok&&c0.wait==null&&c0.total===52;console.log('no wait hrs → no charge',c0.wait,c0.total);
const tx=calcTxt(calc(40,new Date('2026-12-03T00:00:00-05:00'),2));const t2=calcTxt(calc(40,new Date('2026-12-02T23:59:00-05:00'),2));ok=ok&&/2 hr × \$15\)/.test(tx)&&/2 hr × \$12\.5\)/.test(t2);console.log(tx);console.log(t2);
console.log(ok?'WAIT68 PASS':'WAIT68 FAIL');process.exit(ok?0:1);
