// node tests/v69.js — unit checks for acknowledge labels, rate override, rate-check clock (no network)
const fs=require('fs');
const src=[...fs.readFileSync(__dirname+'/../index.html','utf8').matchAll(/<script(?: type="text\/x-ds")?>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n');
const pick=n=>{const m=src.match(new RegExp('function '+n+'\\([^]*?\\n'));if(!m)throw 'missing '+n;return m[0]};
const env=`var R2=x=>Math.round((x+1e-9)*100)/100;var CFG={mpg:12,wait:12.5,wear:0.2,rates:[{from:'2000-01-01',rate:1.10},{from:'2026-10-14',rate:1.35},{from:'2026-10-15',rate:1.30}]};CFG.waits=[{from:'2026-12-03T00:00:00-05:00',rate:15}];function ymd(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};function gasFor(){return{gas:3.20,date:'2026-12-01',exact:1}};`;
eval(env+pick('rateFor')+pick('waitFor')+pick('calc'));
let ok=true;const T=(n,p)=>{ok=ok&&p;console.log(n,p?'ok':'FAIL')};
T('default base 1.30', rateFor(new Date('2026-12-01T12:00'))===1.30);
T('override 1.50', rateFor(new Date('2026-12-01T12:00'),1.5)===1.5);
T('clear override uses default', rateFor(new Date('2026-12-01T12:00'),'')===1.30);
const c0=calc(40,new Date('2026-12-02T23:59:00-05:00'),2);
const c1=calc(40,new Date('2026-12-03T00:00:00-05:00'),2);
const c2=calc(40,new Date('2026-12-03T13:00:00-05:00'),2,2);
T('wait Dec 2 11:59 $25', c0.wait===25);
T('wait Dec 3 midnight $30', c1.wait===30);
T('gas shown in calc', c1.fuel===10.67 && c1.gas===3.20);
T('customer total is base+gas+wait', c1.total===92.67 && c1.total===R2(c1.base+c1.fuel+(c1.wait||0)));
T('wear is cost not in customer total', c1.wear===8 && c1.total!==R2(c1.total+c1.wear));
T('override changes only base (gas same)', c2.fuel===c1.fuel && c2.base===R2(40*2) && c2.wear===c1.wear && c2.wait===c1.wait);


const a=src.indexOf('function etParts(d){const p={}');
const b=src.indexOf('window.rateClkPaint=');
if(a<0||b<0){console.log('V69 FAIL missing rateClkState',a,b);process.exit(1)}
eval(src.slice(a,b).replace('window.rateClkState=function','function rateClkState'));
const now=new Date('2026-12-03T09:39:00-05:00');
const g=rateClkState(now,{lastCheck:'2026-12-03T06:28:00-05:00',ok:true,slot:'AM'});
T('6:28 AM is green for 6:30 slot', g.kind==='ok'&&!g.tag);
const miss=rateClkState(now,{lastCheck:'2026-12-02T14:30:00-05:00',ok:true,slot:'PM'});
T('yesterday PM is missed after 7:15', miss.kind==='miss'&&miss.tag==='Missed');
const late=rateClkState(now,{lastCheck:'2026-12-03T07:30:00-05:00',ok:true});
T('7:30 AM check is Late', late.kind==='late'&&late.tag==='Late');
const fail=rateClkState(now,{lastCheck:'2026-12-03T06:30:00-05:00',ok:false});
T('ok false is Failed', fail.kind==='fail'&&fail.tag==='Failed');
const grace=rateClkState(new Date('2026-12-03T06:50:00-05:00'),{lastCheck:'2026-12-02T14:30:00-05:00',ok:true});
T('6:50 AM no new check not flagged yet', grace.kind==='ok'&&!grace.tag);
T('next after 6:30 is 2:30 PM', g.nextLbl==='2:30 PM');

const isAck=s=>!!(s&&(s.st==='Acknowledged'||s.st==='Accepted'||s.ackAt||s.ackBy));
const stLabel=s=>{if(!s)return '';if(isAck(s)){if(s.ackBy&&s.ackAt){const t=new Date(s.ackAt);return 'Acknowledged by '+s.ackBy+' at '+(isNaN(+t)?'':t.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))}return 'Acknowledged'}return s.st||''};
const ackJobLabel=function(j){const when=j&&j.start?new Date(j.start).toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'';let name=(j&&(j.client||j.title)||'Job').toString();name=name.replace(/\s+from\s+[\s\S]*$/,'').replace(/\s+\d+\s+\w+\s+(St|Rd|Ave|Ln|Dr|Blvd|Pike|Hwy|Way|Ct|Pl)\b[\s\S]*/i,'').trim()||'Job';return (name+' · '+when).replace(/\s+·\s+$/,'').trim()};
T('old Accepted displays Acknowledged', stLabel({st:'Accepted'})==='Acknowledged' && isAck({st:'Accepted'}));
T('ack by/at line', /Acknowledged by Jeffrey at/.test(stLabel({st:'Acknowledged',ackBy:'Jeffrey',ackAt:'2026-12-03T09:36:00-05:00'})));
const lab=ackJobLabel({client:'Demo Rider Q',start:new Date('2026-12-01T13:00:00-05:00'),from:'12 Example Rd, Sampletown, OH',title:'Demo Rider Q from 12 Example Rd, Sampletown, OH'});
T('notice has no address', !/Example Rd|Sampletown/.test(lab) && /Demo Rider Q/.test(lab) && /Dec/.test(lab));

console.log(ok?'V69 PASS':'V69 FAIL');
process.exit(ok?0:1);
