/**
 * Driver Schedule <-> Driver_Schedule_2026 sync (bound Apps Script web app).
 * Writes ONLY to the "All Drivers" tab. Never touches Trips.
 * Deploy > Manage deployments > edit > New version (keeps the same /exec URL). Execute as: Me, Access: Anyone.
 */
const SECRET = 'CHANGE-ME-long-random-text';
const TAB = 'All Drivers';
const HEADERS = ['Date','Weekday','Driver','Client','Pickup','Destination','Return time','Miles','Base charge','Fuel cost','Total','Notes',
                 'Job ID','Wait hrs','Wait charge','Wear (owner)','Owed (owner)','Profit (owner)'];
// Same as Trips formulas: <2026-10-14 1.10, =2026-10-14 1.35, >=2026-10-15 1.30; 12 mpg; wait $12.50/hr; wear $0.20/mi.
const RATES = [{from:'2000-01-01',rate:1.10},{from:'2026-10-14',rate:1.35},{from:'2026-10-15',rate:1.30}];
const MPG = 12, WAIT = 12.5, WEAR = 0.20;
// Proton read-only share links (PRIVATE - only in the deployed script, never in the repo).
const FEEDS = [
  {name:'Pickup Jobs', url:'PASTE-PICKUP-JOBS-ICS-LINK'},
  {name:'Jay',         url:'PASTE-JAY-ICS-LINK'},
  {name:'Jared',       url:'PASTE-JARED-ICS-LINK'},
  {name:'Bruce',       url:'PASTE-BRUCE-ICS-LINK'},
  {name:'Kaci',        url:'PASTE-KACI-ICS-LINK'}
];
/* v68b: wait rate by job start (Jeffrey Dec 3 9:29am: start it for today): $12.50/h before 2026-12-03 12:00 AM ET, $15/h at or after. Cutoff is 2026-12-03T00:00:00-05:00 (midnight EST). Date-only values are that day's midnight ET, so the whole day is the boundary. WAIT (line 12) stays the old rate. */
function waitFor_(d){
  const CUT = Date.parse('2026-12-03T00:00:00-05:00');
  let t = NaN;
  if (d instanceof Date && !isNaN(+d)) t = +d;
  else if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(String(d).trim())) t = Date.parse(String(d).trim() + 'T00:00:00-05:00');
  else if (d != null && d !== '') t = Date.parse(d);
  if (isNaN(t)) return WAIT;
  return t >= CUT ? 15 : WAIT;
}
const CACHE_SECS = 240;
const KEEP = /^(BEGIN:VEVENT$|END:VEVENT$|(UID|SUMMARY|LOCATION|DTSTART|DTEND|RRULE|EXDATE|RECURRENCE-ID|STATUS)[;:])/;

function trimIcs_(s){ // keep only event lines the app needs, and only events that can fall in -365d..+90d
  const now = Date.now(), lo = now - 365*864e5, hi = now + 90*864e5;
  const ymd = d => Utilities.formatDate(new Date(d), 'America/New_York', 'yyyyMMdd');
  const LO = ymd(lo), HI = ymd(hi);
  const lines = s.replace(/\r?\n[ \t]/g,'').split(/\r?\n/);
  const out = []; let ev = null;
  lines.forEach(l => {
    if (l.indexOf('BEGIN:VEVENT')===0) { ev = [l]; return; }
    if (!ev) return;
    if (KEEP.test(l)) ev.push(l);
    if (l.indexOf('END:VEVENT')===0) {
      const txt = ev.join('\n');
      const ds = (txt.match(/^DTSTART[^:]*:(\d{8})/m)||[])[1] || '';
      const rr = (txt.match(/^RRULE:(.*)$/m)||[])[1] || '';
      let keep;
      if (rr) { const u = (rr.match(/UNTIL=(\d{8})/)||[])[1]; keep = ds <= HI && (!u || u >= LO); }
      else keep = ds >= LO && ds <= HI;
      if (keep) out.push(txt);
      ev = null;
    }
  });
  return out.join('\n');
}
function cacheGet_(c,k){ const n = c.get(k+':n'); if (!n) return null; const parts = c.getAll(Array.from({length:+n},(_,i)=>k+':'+i)); let s=''; for (let i=0;i<+n;i++){ const p = parts[k+':'+i]; if (p==null) return null; s+=p; } return s; }
function cachePut_(c,k,s){ const sz=90000, o={}; const n=Math.max(1,Math.ceil(s.length/sz)); for(let i=0;i<n;i++) o[k+':'+i]=s.substr(i*sz,sz); o[k+':n']=String(n); c.putAll(o,CACHE_SECS); }

function jobs_(force){
  const c = CacheService.getScriptCache();
  const ts = c.get('jobs:ts');
  if (!force && ts) {
    const cals = FEEDS.map(f => ({name:f.name, ics:cacheGet_(c,'cal:'+f.name)}));
    if (cals.every(x => x.ics != null)) return {ok:true, cached:true, age:Math.round((Date.now()-Number(ts))/1000), cals};
  }
  const res = UrlFetchApp.fetchAll(FEEDS.map(f => ({url:f.url, muteHttpExceptions:true})));
  const cals = FEEDS.map((f,i) => { const r = res[i]; const ok = r.getResponseCode()===200; const ics = ok ? trimIcs_(r.getContentText()) : ''; if (ok) cachePut_(c,'cal:'+f.name,ics); return {name:f.name, ics, status:r.getResponseCode()}; });
  c.put('jobs:ts', String(Date.now()), CACHE_SECS);
  return {ok:true, cached:false, age:0, cals};
}


function out_(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);}

function tab_(){
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(TAB);
  if (!sh) { sh = ss.insertSheet(TAB); sh.setFrozenRows(1); }
  sh.getRange(1,1,1,HEADERS.length).setValues([HEADERS]).setFontWeight('bold'); // keeps headers current
  return sh;
}

function doGet(e){
  if ((e.parameter.secret||'') !== SECRET) return out_({ok:false,error:'bad secret'});
  if (e.parameter.action === 'abver') return out_(abVer_()); // address book stamp: {ver,n}
  if (e.parameter.action === 'abget') { const v = abVer_(); if (e.parameter.ver && e.parameter.ver === v.ver) return out_({ok:true, same:true, ver:v.ver}); const sn = +e.parameter.since||0; return out_({ok:true, same:false, ver:v.ver, items:kvGet_(sn).items.filter(x => /^c:clients/.test(x.k))}); }
  if (e.parameter.action === 'kvget') return out_(kvGet_(+e.parameter.since||0));
  if (e.parameter.action === 'jobs') { // scoped v1: optional from/to (ms) returns only events in that range (recurring events always kept)
    const o = jobs_(e.parameter.force === '1'); let f = +e.parameter.from||0, t = +e.parameter.to||0;
    const dm = String(e.parameter.date||'').match(/^(\d{4})-(\d{2})-(\d{2})$/); if (dm) { f = new Date(+dm[1], +dm[2]-1, +dm[3]).getTime(); t = f + 864e5; } // single day
    if (e.parameter.scope === 'upcoming') { const d0 = new Date(); d0.setHours(0,0,0,0); f = d0.getTime(); t = f + 400*864e5; } // today onward
    if (!f && !t && e.parameter.all !== '1') { const d0 = new Date(); d0.setHours(0,0,0,0); f = d0.getTime(); t = f + 90*864e5; } // nopast v1: unscoped default is today..+90d (past only when a date/range is asked for)
    if (o.ok && f && t) { o.cals = o.cals.map(c => ({...c, ics: rangeIcs_(c.ics, f, t)})); o.range = [f, t]; }
    return out_(o);
  }
  if (e.parameter.action === 'savedjobs') { const sj = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Saved Jobs'); const now0 = Date.now(), sn = +e.parameter.since||0; if (!sj || sj.getLastRow() < 2) return out_({ok:true, jobs:{}, now:now0, since:sn}); const v = sj.getRange(2,1,sj.getLastRow()-1,3).getValues(); const o = {}; const f0 = +e.parameter.from||0, t0 = +e.parameter.to||0, d0 = new Date(); d0.setHours(0,0,0,0); const today = d0.getTime(), recent = now0 - 30*864e5; v.forEach(r => { const up = r[1] instanceof Date ? r[1].getTime() : 0; if (sn && up <= sn) return; let j; try { j = JSON.parse(r[2]); } catch(x) { return; } const st = j && j.start ? Date.parse(j.start) : NaN; if (f0 && t0) { if (!(st >= f0 && st < t0) && !(sn && up > sn)) return; } else if (!sn) { if (!(isNaN(st) || st >= today || (j && j.rr) || up >= recent)) return; } o[r[0]] = j; }); /* nopast v1: since=0 gives today-onward + changed in last 30d, never full history; from/to asks for a range */ return out_({ok:true, jobs:o, now:now0, since:sn}); } // scoped v1: since= returns only rows updated after it
  if (e.parameter.action === 'getsettings') { // app settings (e.g. owner PIN hash) from 'Settings' tab: key | JSON value
    const st = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Settings'); const o = {};
    if (st && st.getLastRow() >= 2) st.getRange(2,1,st.getLastRow()-1,2).getValues().forEach(r => { if (r[0]) { try { o[r[0]] = JSON.parse(r[1]); } catch(x) {} } });
    return out_({ok:true, settings:o});
  }
  if (e.parameter.action === 'getvehicles') { const sn = +e.parameter.since||0; return out_({ok:true, items:vehRead_().filter(x => !sn || x.ts > sn), now:Date.now(), since:sn}); } // scoped v1: changed-only
  if (e.parameter.action === 'rows') { // read-only: All Drivers rows for shared earnings totals
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TAB);
    if (!sh || sh.getLastRow() < 2) return out_({ok:true, headers:HEADERS, rows:[]});
    const v = sh.getRange(1,1,sh.getLastRow(),sh.getLastColumn()).getValues();
    const tz = Session.getScriptTimeZone();
    const rows = v.slice(1).map(r => r.map(x => x instanceof Date ? Utilities.formatDate(x, tz, 'yyyy-MM-dd') : x));
    return out_({ok:true, headers:v[0], rows});
  }
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('GasLookup');
  const v = sh.getRange(2,1,sh.getLastRow()-1,2).getValues();
  const prices = {};
  v.forEach(r => { if (r[0] instanceof Date && typeof r[1] === 'number') prices[Utilities.formatDate(r[0], Session.getScriptTimeZone(), 'yyyy-MM-dd')] = r[1]; });
  return out_({ok:true, prices, rates:RATES, mpg:MPG, wait:WAIT, waits:[{from:'2026-12-03T00:00:00-05:00',rate:15}], wear:WEAR});
}

function doPost(e){
  let b; try { b = JSON.parse(e.postData.contents); } catch(x) { return out_({ok:false,error:'bad json'}); }
  if (b.secret !== SECRET) return out_({ok:false,error:'bad secret'});
  if (b.action === 'kvput' && Array.isArray(b.items)) return out_(kvPut_(b.items));
  if (b.action === 'savevehicles' && Array.isArray(b.items)) { // shared vehicle/equipment status, last-write-wins by ts
    const lockV = LockService.getScriptLock(); lockV.waitLock(10000);
    try {
      const sh = vehTab_(), last = sh.getLastRow(), keys = last >= 2 ? sh.getRange(2,1,last-1,7).getValues() : [];
      let written = 0;
      b.items.forEach(it => {
        if (!it || !it.key || !it.rec) return;
        let r = 0; for (let i=0;i<keys.length;i++) if (keys[i][0] === it.key) { r = i+2; break; }
        const ts = Number(it.ts)||0;
        if (r && Number(keys[r-2][6]||0) >= ts) return; // stored copy is newer or same
        if (!r) { r = sh.getLastRow() + 1; keys.push([it.key,'','','','','',ts]); } else keys[r-2][6] = ts;
        const rec = it.rec;
        sh.getRange(r,1,1,8).setValues([[it.key, it.kind||'', rec.name||'', rec.status||'', rec.back||'', rec.notes||rec.note||'', ts, JSON.stringify(rec)]]);
        written++;
      });
      return out_({ok:true, written, items:vehRead_()});
    } finally { lockV.releaseLock(); }
  }
  if (b.action === 'savejob' && b.id && b.job) { // app-saved job (JSON) in 'Saved Jobs' tab, keyed by UID
    const lock0 = LockService.getScriptLock(); lock0.waitLock(10000);
    try {
      const ss = SpreadsheetApp.getActiveSpreadsheet(); let sj = ss.getSheetByName('Saved Jobs');
      if (!sj) { sj = ss.insertSheet('Saved Jobs'); sj.getRange(1,1,1,3).setValues([['UID','Updated','Job JSON']]).setFontWeight('bold'); sj.setFrozenRows(1); }
      const last = sj.getLastRow(); let r = 0;
      if (last >= 2) { const ids = sj.getRange(2,1,last-1,1).getValues(); for (let i=0;i<ids.length;i++) if (ids[i][0] === b.id) { r = i+2; break; } }
      if (!r) r = last + 1;
      sj.getRange(r,1,1,3).setValues([[b.id, new Date(), JSON.stringify(b.job)]]);
      return out_({ok:true, row:r});
    } finally { lock0.releaseLock(); }
  }
  if (b.action === 'savesetting' && b.key && b.value) { // one app setting, last-write-wins by value.ts
    const lockS = LockService.getScriptLock(); lockS.waitLock(10000);
    try {
      const ss = SpreadsheetApp.getActiveSpreadsheet(); let st = ss.getSheetByName('Settings');
      if (!st) { st = ss.insertSheet('Settings'); st.getRange(1,1,1,3).setValues([['Key','Value (JSON)','Updated']]).setFontWeight('bold'); st.setFrozenRows(1); }
      const last = st.getLastRow(); let r = 0, cur = null;
      if (last >= 2) { const v = st.getRange(2,1,last-1,2).getValues(); for (let i=0;i<v.length;i++) if (v[i][0] === b.key) { r = i+2; try { cur = JSON.parse(v[i][1]); } catch(x) {} break; } }
      if (cur && (+cur.ts||0) > (+b.value.ts||0)) return out_({ok:true, stale:true, value:cur});
      if (!r) r = last + 1;
      st.getRange(r,1,1,3).setValues([[b.key, JSON.stringify(b.value), new Date()]]);
      return out_({ok:true, row:r});
    } finally { lockS.releaseLock(); }
  }
  if (b.action === 'savefeedback' && b.id && b.ticket) { // app feedback tickets in 'Feedback' tab, keyed by ticket id
    const lockF = LockService.getScriptLock(); lockF.waitLock(10000);
    try {
      const ss = SpreadsheetApp.getActiveSpreadsheet(); let fb = ss.getSheetByName('Feedback'); const t = b.ticket;
      const H = ['ID','Created','Name','Type','Area','Section','Title','Details','Priority','Status','Notes','Updated'];
      if (!fb) { fb = ss.insertSheet('Feedback'); fb.getRange(1,1,1,H.length).setValues([H]).setFontWeight('bold'); fb.setFrozenRows(1); }
      const last = fb.getLastRow(); let r = 0;
      if (last >= 2) { const ids = fb.getRange(2,1,last-1,1).getValues(); for (let i=0;i<ids.length;i++) if (ids[i][0] === b.id) { r = i+2; break; } }
      if (!r) r = last + 1;
      fb.getRange(r,1,1,H.length).setValues([[b.id, t.ts||'', t.name||'', t.type||'', t.area||'', t.section||'', t.title||'', t.details||'', t.priority||'', t.status||'Open', t.notes||'', new Date()]]);
      return out_({ok:true, row:r});
    } finally { lockF.releaseLock(); }
  }
  if (b.action !== 'upsert' || !b.id || !Array.isArray(b.row)) return out_({ok:false,error:'bad request'});
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = tab_();
    const last = sh.getLastRow();
    let r = 0;
    if (last >= 2) { const ids = sh.getRange(2,13,last-1,1).getValues(); for (let i=0;i<ids.length;i++) if (ids[i][0] === b.id) { r = i+2; break; } }
    if (!r) r = last + 1;
    const row = b.row, num = x => (x === '' || x == null || isNaN(Number(x))) ? '' : Number(x);
    // A-H values
    sh.getRange(r,1,1,8).setValues([[row[0],row[1],row[2],row[3],row[4],row[5],row[6],num(row[7])]]);
    const d = 'DATEVALUE(A'+r+')';
    const rate = 'IF('+d+'>=DATE(2026,10,15),1.3,IF('+d+'>=DATE(2026,10,14),1.35,1.1))';
    const gas = 'VLOOKUP('+d+',GasLookup!$A$2:$B$400,2,FALSE)';
    // I Base = trip total - fuel (excl. wait), J Fuel, K Total = ROUND(mi*(rate+gas/12),2) + wait charge
    sh.getRange(r,9,1,3).setFormulas([[
      '=IFERROR(IF(H'+r+'="","",ROUND(H'+r+'*('+rate+'+'+gas+'/'+MPG+'),2)-J'+r+'),"")',
      '=IFERROR(IF(H'+r+'="","",ROUND(H'+r+'*'+gas+'/'+MPG+',2)),"")',
      '=IFERROR(IF(H'+r+'="","",ROUND(H'+r+'*('+rate+'+'+gas+'/'+MPG+'),2)+N(O'+r+')),"")'
    ]]);
    // L Notes, M Job ID, N Wait hrs (values)
    sh.getRange(r,12,1,3).setValues([[row[11]||'', b.id, num(row[12])]]);
    // O Wait charge, P Wear, Q Owed, R Profit (owner-only formulas)
    // v68: bake the wait rate from the job start (b.start ISO from the app; else date-only row[0] = that calendar date, date-only column A is midnight ET of that day, so Dec 3+ gets $15)
    const wr = waitFor_(b.start || row[0]);
    sh.getRange(r,15,1,4).setFormulas([[
      '=IF(ISNUMBER(N'+r+'),ROUND(N'+r+'*'+wr+',2),"")',
      '=IF(H'+r+'="","",ROUND(H'+r+'*'+WEAR+',2))',
      '=IF(H'+r+'="","",ROUND(P'+r+'+N(J'+r+'),2))',
      '=IF(K'+r+'="","",ROUND(K'+r+'-P'+r+'-N(J'+r+'),2))'
    ]]);
    return out_({ok:true,row:r});
  } finally { lock.releaseLock(); }
}

// Vehicles tab: Key | Kind | Name | Status | Expected back | Notes | Updated (ms) | Record JSON
function vehTab_(){
  const ss = SpreadsheetApp.getActiveSpreadsheet(); let sh = ss.getSheetByName('Vehicles');
  if (!sh) { sh = ss.insertSheet('Vehicles'); sh.getRange(1,1,1,8).setValues([['Key','Kind','Name','Status','Expected back','Notes','Updated (ms)','Record JSON']]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function vehRead_(){
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Vehicles');
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2,1,sh.getLastRow()-1,8).getValues().map(r => { let rec = null; try { rec = JSON.parse(r[7]); } catch(x) {} return rec ? {key:r[0], kind:r[1], ts:Number(r[6])||0, rec} : null; }).filter(Boolean);
}

// ---- generic sync (kv-sync v1): 'Sync' tab  Key | Updated(ms) | By | Deleted | JSON ; last-write-wins by Updated
function kvSheet_(){ const ss=SpreadsheetApp.getActiveSpreadsheet(); let sh=ss.getSheetByName('Sync'); if(!sh){ sh=ss.insertSheet('Sync'); sh.appendRow(['Key','Updated','By','Deleted','JSON']); } return sh; }
function kvGet_(since){ const sh=kvSheet_(), n=sh.getLastRow(); if(n<2) return {ok:true,items:[],now:Date.now()};
  const v=sh.getRange(2,1,n-1,5).getValues(), items=[];
  v.forEach(r=>{ if(+r[1]>since) items.push({k:String(r[0]),ts:+r[1],by:String(r[2]),del:r[3]===true||r[3]==='TRUE',v:r[4]?String(r[4]):''}); });
  return {ok:true,items:items,now:Date.now()}; }
function kvPut_(items){ const lock=LockService.getScriptLock(); lock.waitLock(20000);
  try{ const ss=SpreadsheetApp.getActiveSpreadsheet(), sh=kvSheet_(), n=sh.getLastRow(), idx={}; let now=Date.now();
    if(n>=2) sh.getRange(2,1,n-1,5).getValues().forEach((r,i)=>idx[String(r[0])]={row:i+2,old:r});
    const add=[], hist=[], out={};
    items.slice(0,500).forEach(it=>{ if(!it||!it.k) return; const ts=now++; // server time stamps every write: last write to arrive wins
      const row=[String(it.k),ts,String(it.by||''),!!it.del,it.del?'':String(it.v||'').slice(0,49000)], ex=idx[it.k];
      if(ex){ if(ex.row>0){ hist.push([new Date(ts)].concat(ex.old)); sh.getRange(ex.row,1,1,5).setValues([row]); } else add[ex.ai]=row; ex.old=row; }
      else { idx[it.k]={row:-1,ai:add.length,old:row}; add.push(row); }
      out[it.k]=ts; });
    if(add.length) sh.getRange(sh.getLastRow()+1,1,add.length,5).setValues(add);
    if(hist.length){ let h=ss.getSheetByName('SyncHistory'); if(!h){ h=ss.insertSheet('SyncHistory'); h.appendRow(['Replaced at','Key','Updated','By','Deleted','JSON (losing/older version)']); } h.getRange(h.getLastRow()+1,1,hist.length,6).setValues(hist); }
    return {ok:true,ts:out,now:Date.now()}; } finally { lock.releaseLock(); } }

// scoped v1: keep only VEVENTs whose DTSTART falls in [f,t) (ms); events with RRULE/RECURRENCE-ID are always kept
function rangeIcs_(ics, f, t){
  if (!ics) return ics; const out = []; let ev = null;
  ics.split(/\r?\n/).forEach(l => {
    if (l === 'BEGIN:VEVENT') { ev = [l]; return; }
    if (ev) { ev.push(l); if (l === 'END:VEVENT') { const b = ev.join('\n'); const m = b.match(/DTSTART[^:]*:(\d{8})(T(\d{6}))?(Z?)/);
      let keep = /RRULE|RECURRENCE-ID/.test(b) || !m;
      if (!keep) { const d = m[1], tm = m[3]||'000000'; const ms = new Date(+d.slice(0,4), +d.slice(4,6)-1, +d.slice(6,8), +tm.slice(0,2), +tm.slice(2,4)).getTime(); const mg = m[4] ? 12*36e5 : 0; /* UTC stamps: 12h slack; local/floating: exact */ keep = ms >= f - mg && ms < t + mg; }
      if (keep) out.push(b); ev = null; } return; }
    out.push(l);
  });
  return out.join('\n');
}

// address book version: count + newest Updated of Sync rows with key c:clients* (cheap stamp; data fetched only when it differs)
function abVer_(){ const sh=kvSheet_(), n=sh.getLastRow(); if(n<2) return {ok:true,ver:'0:0',n:0};
  const v=sh.getRange(2,1,n-1,2).getValues(); let c=0, m=0; v.forEach(r=>{ if(/^c:clients/.test(String(r[0]))){ c++; m=Math.max(m,+r[1]||0); } });
  return {ok:true, ver:c+':'+m, n:c}; }
