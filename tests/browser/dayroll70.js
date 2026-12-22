// node tests/browser/dayroll70.js — Complete day advances Current to the next day's jobs;
// unfinished day + midnight (live clock jump and reopen) adds the next day's jobs without duplicates or lost edits.
// 390px, network mocked, made-up jobs only.
const p=require('puppeteer-core');
const U=process.env.U||'http://127.0.0.1:8848/index.html';
const W=ms=>new Promise(r=>setTimeout(r,ms));
const results=[];
const ok=(name,cond,extra)=>{results.push({name,pass:!!cond,extra});console.log((cond?'PASS':'FAIL')+' '+name+(extra?' '+JSON.stringify(extra):''));return!!cond};
let _b;
const killer=setTimeout(()=>{console.log('DAYROLL70 TIMEOUT');try{_b&&_b.close()}catch(e){}process.exit(2)},180000);

const CLOCK=`(function(){const R=Date;let saved=null;try{saved=sessionStorage.__clockT?+sessionStorage.__clockT:null}catch(e){}window.__clock={t:saved};function F(...a){if(!(this instanceof F))return a.length?new R(...a):new R(window.__clock.t??R.now()).toString();return a.length?new R(...a):new R(window.__clock.t??R.now())}F.now=()=>window.__clock.t??R.now();F.parse=R.parse;F.UTC=R.UTC;F.prototype=R.prototype;window.Date=F})();`;

(async()=>{
 const b=_b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage'],protocolTimeout:60000});
 const ctx=await b.createBrowserContext();
 const pg=await ctx.newPage();
 pg.setDefaultTimeout(20000);pg.setDefaultNavigationTimeout(20000);
 await pg.emulate({viewport:{width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2},userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'});
 await pg.setRequestInterception(true);
 pg.on('request',r=>{const u=r.url();
  if(/script\.google/.test(u))return r.respond({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:'{"ok":true,"items":[],"now":1,"ts":{}}'});
  if(/api\.open-meteo\.com|nominatim|photon|openstreetmap/.test(u))return r.respond({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:'{}'});
  if(/^https?:\/\/(localhost|127\.0\.0\.1)/.test(u)||/^data:/.test(u)||/^blob:/.test(u))return r.continue();
  return r.respond({status:200,body:''})});
 const errs=[];pg.on('pageerror',e=>errs.push(String(e.message||e)));pg.on('dialog',d=>d.accept().catch(()=>{}));
 await pg.evaluateOnNewDocument(CLOCK);
 await pg.goto(U+'?x='+Date.now(),{waitUntil:'domcontentloaded'});
 await pg.waitForFunction('typeof jobs!=="undefined"&&typeof render==="function"&&typeof completeDay==="function"&&typeof curWin==="function"',{timeout:20000});
 await W(700);

 const uids=()=>pg.evaluate(()=>[...document.querySelectorAll('#caday .jh')].map(h=>((h.getAttribute('onclick')||'').match(/tog\('([^']+)'\)/)||[])[1]).filter(Boolean));
 const upUids=()=>pg.evaluate(()=>[...document.querySelectorAll('#caup .jh')].map(h=>((h.getAttribute('onclick')||'').match(/tog\('([^']+)'\)/)||[])[1]).filter(Boolean));
 const snap=()=>pg.evaluate(()=>{
   const W=curWin(0),S=ST();
   const ids=[...document.querySelectorAll('#caday .jh')].map(h=>((h.getAttribute('onclick')||'').match(/tog\('([^']+)'\)/)||[])[1]).filter(Boolean);
   const count=u=>ids.filter(x=>x===u).length;
   return{
     win:{from:W.from,thru:W.thru,today:W.today,multi:W.multi},
     ids, uniq:[...new Set(ids)],
     dups:ids.filter((u,i)=>ids.indexOf(u)!==i),
     badge:(document.querySelector('#caday b')||{}).textContent||'',
     tread:(document.getElementById('tread')||{}).innerText||'',
     st:{T1:S.T1&&S.T1.st,T2:S.T2&&S.T2.st,TM:S.TM&&S.TM.st,TN:S.TN&&S.TN.st,YS:S.YS&&S.YS.st},
     note:S.T1&&S.T1.tn,
     miles:S.T1&&S.T1.mi,
     counts:{T1:count('T1'),TM:count('TM'),TN:count('TN'),YS:count('YS')}
   };
 });

 const seed=async()=>pg.evaluate(()=>{
   try{document.getElementById('alarmdlg')&&document.getElementById('alarmdlg').remove();document.getElementById('alarmov')&&document.getElementById('alarmov').remove()}catch(e){}
   window.__clock.t=null;try{sessionStorage.removeItem('__clockT')}catch(e){}
   const at=(day,h,m)=>{const d=new Date();d.setDate(d.getDate()+day);d.setHours(h,m||0,0,0);return d};
   const mk=(id,start,cl)=>({uid:id,evuid:id,start,end:new Date(+start+90*6e4),endT:new Date(+start+90*6e4),hrs:1.5,driver:'BB',client:cl,title:cl,raw:cl,from:'1 Test St, Sampletown, OH',to:'2 Demo Ave, Sampletown, OH',pax:1});
   jobs.length=0;
   jobs.push(mk('YS',at(-1,11,0),'Echo Yesterday'));
   jobs.push(mk('T1',at(0,9,0),'Alpha Ride'));
   jobs.push(mk('T2',at(0,14,0),'Bravo Ride'));
   jobs.push(mk('TM',at(1,10,0),'Delta Tomorrow'));
   jobs.push(mk('TN',at(2,11,0),'Foxtrot Next'));
   const s=ST();
   ['YS','T1','T2','TM','TN'].forEach(u=>{if(s[u]){const n={...s[u]};delete n.st;delete n.tn;delete n.mi;s[u]=n}});
   LS.st=JSON.stringify(s);
   try{EXPALL=false;EXP.clear()}catch(e){}
   try{caReset()}catch(e){}
   curWinReset();
   const drv=document.getElementById('drv');
   if(drv){if(![...drv.options].some(o=>o.value==='BB'))drv.insertAdjacentHTML('beforeend','<option value="BB">BB</option>');drv.value='BB';LS.drv='BB'}
   show('driver');render();
   return curWin();
 });
 await W(450);

 await seed();
 let s=await snap();
 ok('default Current is calendar today only', s.ids.includes('T1')&&s.ids.includes('T2')&&!s.ids.includes('TM')&&!s.ids.includes('YS')&&s.win.from===s.win.today&&!s.win.multi, s);
 await pg.evaluate(()=>show('up'));await W(300);
 let up=await upUids();
 ok('Upcoming holds tomorrow before Complete day', up.includes('TM')&&!up.includes('T1'), up);
 await pg.evaluate(()=>show('driver'));await W(250);

 // Complete day with open jobs does not advance
 await pg.evaluate(()=>completeDay());await W(500);
 s=await snap();
 ok('Complete day with open jobs stays on today', s.ids.includes('T1')&&!s.ids.includes('TM')&&s.win.from===s.win.today, s);

 // edit a job, complete remaining, Complete day -> next day's jobs
 await pg.evaluate(()=>{setSt('T1','tn','keep-this-note');setSt('T1','mi','12.5');setSt('T1','st','Done');setSt('T2','st','Done');window._curAdv=0;completeDay()});
 await W(700);
 s=await snap();
 ok('Complete day shows next day jobs on Current', s.ids.includes('TM')&&!s.ids.includes('T1')&&!s.ids.includes('T2')&&/TOMORROW/.test(s.badge)&&s.win.from!==s.win.today, s);
 ok('Complete day keeps prior job edits in storage', s.note==='keep-this-note'&&String(s.miles)==='12.5'&&s.st.T1==='Done', s);
 await pg.evaluate(()=>show('up'));await W(300);
 up=await upUids();
 ok('Upcoming no longer lists the advanced day', !up.includes('TM')&&up.includes('TN'), up);
 await pg.evaluate(()=>show('find'));await W(300);
 const findHas=await pg.evaluate(()=>!!document.getElementById('cafind'));
 ok('Find tab still opens after advance', findHas);
 await pg.evaluate(()=>show('driver'));await W(250);

 // Unfinished day + live midnight: keep today jobs, add tomorrow, no dups, keep edits
 await seed();
 await pg.evaluate(()=>{setSt('T1','tn','midnight-note');setSt('T1','mi','9');});
 const beforeMid=await snap();
 await pg.evaluate(()=>{
   const n=new Date();n.setHours(24,0,5,0);window.__clock.t=+n;try{sessionStorage.__clockT=String(+n)}catch(e){}
   curWin();render();
 });
 await W(500);
 s=await snap();
 ok('live midnight adds next day jobs beside unfinished today', s.ids.includes('T1')&&s.ids.includes('T2')&&s.ids.includes('TM')&&s.win.multi&&s.win.from===beforeMid.win.from, s);
 ok('live midnight does not duplicate jobs', s.dups.length===0&&s.counts.T1===1&&s.counts.TM===1, s);
 ok('live midnight keeps edits and open status', s.note==='midnight-note'&&String(s.miles)==='9'&&s.st.T1!=='Done', s);
 await pg.evaluate(()=>{curWin();render();curWin();render()});
 await W(300);
 s=await snap();
 ok('repeat midnight ticks still do not duplicate', s.dups.length===0&&s.counts.T1===1&&s.counts.TM===1&&s.ids.includes('T1')&&s.ids.includes('TM'), s);

 // completing the rolled-over window advances past both days
 await pg.evaluate(()=>{['T1','T2','TM'].forEach(u=>setSt(u,'st','Done'));window._curAdv=0;completeDay()});
 await W(700);
 s=await snap();
 ok('Complete day after rollover shows the day after the combined window', s.ids.includes('TN')&&!s.ids.includes('T1')&&!s.ids.includes('TM'), s);

 // Reopen after midnight: persist window + jobs + edits, reload with clock on next day
 await seed();
 await pg.evaluate(()=>{
   setSt('T1','tn','reopen-note');setSt('T1','mi','7.5');
   LS.jobcache=JSON.stringify(jobs);
   const y=curYmd();LS.curFrom=y;LS.curThru=y;
 });
 await W(450);
 const ymdToday=await pg.evaluate(()=>curYmd());
 await pg.evaluate(()=>{const n=new Date();n.setHours(24,1,0,0);window.__clock.t=+n;sessionStorage.__clockT=String(+n);sessionStorage.__keepJobs=LS.jobcache||JSON.stringify(jobs)});
 await pg.goto(U+'?reopen='+Date.now(),{waitUntil:'domcontentloaded'});
 await pg.waitForFunction('typeof jobs!=="undefined"&&typeof render==="function"&&typeof curWin==="function"',{timeout:20000});
 await W(900);
 await pg.evaluate(()=>{
   try{const raw=sessionStorage.__keepJobs||LS.jobcache;if(raw){jobs=JSON.parse(raw).map(j=>({...j,start:j.start?new Date(j.start):null,endT:j.endT?new Date(j.endT):null}))}}catch(e){}
   const drv=document.getElementById('drv');
   if(drv){if(![...drv.options].some(o=>o.value==='BB'))drv.insertAdjacentHTML('beforeend','<option value="BB">BB</option>');drv.value='BB'}
   show('driver');render();
 });
 await W(500);
 s=await snap();
 ok('reopen after midnight adds next day and keeps unfinished jobs', s.ids.includes('T1')&&s.ids.includes('TM')&&s.win.multi, {s,ymdToday});
 ok('reopen after midnight keeps edits and does not duplicate', s.note==='reopen-note'&&String(s.miles)==='7.5'&&s.dups.length===0&&s.counts.T1===1&&s.counts.TM===1, s);

 // Completed day, then reopen next morning: Current is the new calendar day, yesterday done jobs stay off Current
 await pg.evaluate(()=>{window.__clock.t=null;try{sessionStorage.removeItem('__clockT')}catch(e){}});
 await seed();
 await pg.evaluate(()=>{['T1','T2'].forEach(u=>setSt(u,'st','Done'));window._curAdv=0;completeDay();LS.jobcache=JSON.stringify(jobs);sessionStorage.__keepJobs=LS.jobcache});
 await W(450);
 await pg.evaluate(()=>{const n=new Date();n.setHours(24,1,0,0);window.__clock.t=+n;sessionStorage.__clockT=String(+n)});
 await pg.goto(U+'?done='+Date.now(),{waitUntil:'domcontentloaded'});
 await pg.waitForFunction('typeof jobs!=="undefined"&&typeof curWin==="function"',{timeout:20000});
 await W(900);
 await pg.evaluate(()=>{
   try{const raw=sessionStorage.__keepJobs||LS.jobcache;if(raw){jobs=JSON.parse(raw).map(j=>({...j,start:j.start?new Date(j.start):null,endT:j.endT?new Date(j.endT):null}))}}catch(e){}
   const drv=document.getElementById('drv');
   if(drv){if(![...drv.options].some(o=>o.value==='BB'))drv.insertAdjacentHTML('beforeend','<option value="BB">BB</option>');drv.value='BB'}
   show('driver');render();
 });
 await W(400);
 s=await snap();
 ok('reopen after a completed day shows the new calendar day only', s.ids.includes('TM')&&!s.ids.includes('T1')&&!s.win.multi, s);

 const fatal=errs.filter(e=>!/Failed to load|AbortError|Failed to fetch/i.test(e));
 ok('no page errors', fatal.length===0, fatal.slice(0,6));

 const fail=results.filter(r=>!r.pass);
 console.log('RESULT', fail.length?'FAIL':'PASS', results.filter(r=>r.pass).length+'/'+results.length);
 await b.close();
 clearTimeout(killer);
 process.exit(fail.length?1:0);
})().catch(e=>{console.error('DAYROLL70 CRASH',e);try{_b&&_b.close()}catch(x){}process.exit(2)});
