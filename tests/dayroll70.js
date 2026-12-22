// node tests/dayroll70.js — unit: Current work-day window tick / advance (no browser)
const fs=require('fs');
const src=fs.readFileSync(__dirname+'/../index.html','utf8');
let bad=0;const ok=(c,t,x)=>{if(!c){bad++;console.log('FAIL',t,x||'')}else console.log('ok',t)};
ok(/content="2026-12-22\.70"/.test(src),'app version is 2026-12-22.70');
ok(/function curWin\(/.test(src)&&/function curAdvance\(/.test(src)&&/function curWinReset\(/.test(src),'work-day helpers exist');
ok(/LS\.curFrom/.test(src)&&/LS\.curThru/.test(src),'window persisted in LS.curFrom / LS.curThru');
ok(/if\(today>thru\)thru=today/.test(src),'midnight grows thru through calendar today');
ok(/function curAdvance\(\)\{const W=curWin\(\),n=curDayStart\(W\.thru\);n\.setDate\(n\.getDate\(\)\+1\)/.test(src),'complete-day advance moves to the day after thru');

const LS={};
function curYmd(d){d=d||new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function curDayStart(s){const d=s?new Date(String(s)+'T00:00:00'):new Date();d.setHours(0,0,0,0);return d}
function curWin(tick){const today=curYmd(),okd=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'');let from=LS.curFrom,thru=LS.curThru;if(!okd(from))from=today;if(!okd(thru))thru=from;if(thru<from)thru=from;if(today>thru)thru=today;if(tick!==0){if(LS.curFrom!==from)LS.curFrom=from;if(LS.curThru!==thru)LS.curThru=thru}const t0=curDayStart(from),t1=curDayStart(thru);t1.setDate(t1.getDate()+1);return{from,thru,t0,t1,today,multi:from!==thru}}
function curAdvance(){const W=curWin(),n=curDayStart(W.thru);n.setDate(n.getDate()+1);const y=curYmd(n);LS.curFrom=y;LS.curThru=y;return curWin(0)}

const RealDate=Date;
function freeze(iso){
  const t=+new RealDate(iso);
  function FakeDate(...args){
    if(!(this instanceof FakeDate))return args.length?new RealDate(...args):new RealDate(t).toString();
    return args.length?new RealDate(...args):new RealDate(t);
  }
  FakeDate.now=()=>t;FakeDate.parse=RealDate.parse;FakeDate.UTC=RealDate.UTC;FakeDate.prototype=RealDate.prototype;
  global.Date=FakeDate;
}

freeze('2026-12-22T15:00:00');
LS.curFrom=LS.curThru=undefined;
let W=curWin();
ok(W.from==='2026-12-22'&&W.thru==='2026-12-22'&&!W.multi,'fresh window is calendar today');
W=curAdvance();
ok(W.from==='2026-12-23'&&W.thru==='2026-12-23','complete day advances to tomorrow while still Dec 22');
freeze('2026-12-23T00:01:00');
W=curWin();
ok(W.from==='2026-12-23'&&W.thru==='2026-12-23'&&!W.multi,'after advance, next calendar day keeps the same Current day');

LS.curFrom=LS.curThru='2026-12-22';
freeze('2026-12-23T00:01:00');
W=curWin();
ok(W.from==='2026-12-22'&&W.thru==='2026-12-23'&&W.multi,'unfinished day + midnight adds the new day and keeps the old from');
W=curWin();
ok(W.from==='2026-12-22'&&W.thru==='2026-12-23','second tick does not grow or duplicate the window');
freeze('2026-12-24T08:00:00');
W=curWin();
ok(W.from==='2026-12-22'&&W.thru==='2026-12-24','closed across two midnights keeps every unfinished day through today');
W=curAdvance();
ok(W.from==='2026-12-25'&&W.thru==='2026-12-25','completing a rolled-over window advances past the last included day');

global.Date=RealDate;
console.log(bad?'DAYROLL70 FAIL':'DAYROLL70 PASS');
process.exit(bad?1:0);
