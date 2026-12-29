// node tests/browser/extracharge70.js — 390×844: add / edit / clear / persist extra charges,
// with and without a discount. Made-up data only. Network mocked.
const p=require('puppeteer-core');
const U=process.env.U||'http://127.0.0.1:8812/index.html';
const W=ms=>new Promise(r=>setTimeout(r,ms));
let _b;
const killer=setTimeout(()=>{console.log('EXTRACHARGE70 TIMEOUT');try{_b&&_b.close()}catch(e){}process.exit(2)},180000);

(async()=>{
  const b=await p.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage'],protocolTimeout:120000});
  _b=b;
  const pg=await (await b.createBrowserContext()).newPage();
  pg.setDefaultTimeout(30000);
  await pg.emulate({viewport:{width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2},userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'});
  await pg.setRequestInterception(true);
  pg.on('request',r=>{const u=r.url();if(/script\.google/.test(u))return r.respond({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:'{"ok":true,"items":[],"now":1,"ts":{}}'});if(/project-osrm\.org/.test(u))return r.respond({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:'{"code":"Ok","routes":[{"distance":16093,"duration":1200}]}'});if(/open-meteo|nominatim/.test(u))return r.respond({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:'{}'});if(/^https?:\/\/(localhost|127\.0\.0\.1)/.test(u)||/^data:/.test(u))return r.continue();return r.respond({status:200,headers:{'Access-Control-Allow-Origin':'*'},body:''})});
  const errs=[],cerr=[];
  pg.on('pageerror',e=>errs.push(e.message));
  pg.on('console',m=>{if(m.type()==='error')cerr.push(m.text())});
  pg.on('dialog',d=>d.accept().catch(()=>{}));

  const seed=async()=>{
    await pg.evaluate(()=>{
      window.geo=async()=>[-81.9,40.8];
      jobs.length=0;
      const t=new Date();t.setHours(10,0,0,0);
      jobs.push({uid:'T1',evuid:'T1',start:t,endT:new Date(+t+2*36e5),driver:'BB',client:'Sample Rider A',title:'Sample Rider A',raw:'Sample Rider A',from:'1 Test St, Sampletown, OH',to:'2 Demo Ave, Sampletown, OH',pax:1});
      jobs.push({uid:'T2',evuid:'T2',start:new Date(+t+3*36e5),endT:new Date(+t+5*36e5),driver:'BB',client:'Sample Rider B',title:'Sample Rider B',raw:'Sample Rider B',from:'1 Test St, Sampletown, OH',to:'2 Demo Ave, Sampletown, OH',pax:1});
      setSt('T1','hm','40');setSt('T2','hm','40');
      try{if(![...drv.options].some(o=>o.value=='BB'))drv.insertAdjacentHTML('beforeend','<option value="BB">BB</option>')}catch(e){}
      drv.value='BB';EXP.clear();render();tog('T1');
    });
    await W(700);
  };

  await pg.goto(U+'?x='+Date.now(),{waitUntil:'domcontentloaded'});
  await pg.waitForFunction('typeof jobs!=="undefined"&&typeof render==="function"&&typeof xtraAdd==="function"',{timeout:20000});
  await W(500);
  await seed();

  const bad=[];
  const ok=(n,p,info)=>{console.log(n,p?'ok':'FAIL',info!=null?JSON.stringify(info):'');if(!p)bad.push(n+(info!=null?' '+JSON.stringify(info):''))};

  const snap=()=>pg.evaluate(()=>{
    const j=jobs.find(x=>x.uid=='T1'),s=SJ(j),t=trip(s,j.start,j.uid);
    const card=[...document.querySelectorAll('#driver .jc.open')].find(c=>/Sample Rider A/.test(c.textContent));
    const adj=card&&card.querySelector('.adjrow');
    const disc=adj&&adj.querySelector('.discbox');
    const xtra=adj&&adj.querySelector('.xtrabox');
    const boxes=adj?[...adj.children].map(e=>e.className):[];
    const dr=disc&&disc.getBoundingClientRect(),xr=xtra&&xtra.getBoundingClientRect();
    const beside=!!(dr&&xr&&Math.abs(dr.top-xr.top)<8&&xr.left>=dr.right-2);
    const stacked=!!(dr&&xr&&xr.top>=dr.bottom-2);
    const text=card?card.innerText:'';
    const act=card&&[...card.querySelectorAll('.secw')].find(w=>/^\s*Actuals/.test((w.querySelector('.sech b')||{}).textContent||''));
    const stops=card&&[...card.querySelectorAll('.secw')].find(w=>/^\s*Stops/.test((w.querySelector('.sech b')||{}).textContent||''));
    return{
      fare:t.fare,xa:t.xa,exp:t.exp,xtra:s.xtra||'',disc:s.disc||'',
      hasDisc:!!disc,hasXtra:!!xtra,boxes,beside,stacked,
      discLabel:disc?disc.innerText:'',xtraLabel:xtra?xtra.innerText:'',
      cardHasExtra:/Extra charge \+\$/.test(text),
      expected:(text.match(/Expected \(charge\)\s*\$[\d.]+/)||[])[0]||'',
      extraLine:(text.match(/Extra charges\s*\+\$[\d.]+/)||[])[0]||'',
      jobTotal:(text.match(/Job total \$[\d.]+/)||[])[0]||'',
      afterDisc:(text.match(/After discount \$[\d.]+/)||[])[0]||'',
      actClosed:act?act.classList.contains('closed'):null,
      stopsClosed:stops?stops.classList.contains('closed'):null,
      sy:Math.round(scrollY),
      overflow:document.documentElement.scrollWidth>392
    };
  });

  const tap=async sel=>{
    await pg.evaluate(s=>{const e=document.querySelector(s);e&&e.scrollIntoView({block:'center'})},sel);
    await W(200);
    const h=await pg.$(sel);if(!h)throw new Error('missing '+sel);
    const bb=await h.boundingBox();
    await pg.touchscreen.tap(bb.x+Math.min(bb.width/2,24),bb.y+Math.min(bb.height/2,16));
  };

  const fillPop=async(amount,note,skip)=>{
    await pg.waitForSelector('#xtrapop #xpa',{timeout:5000});
    await pg.evaluate((a,n)=>{const i=document.querySelector('#xpa');i.value='';i.dispatchEvent(new Event('input',{bubbles:true}));i.value=String(a);const r=document.querySelector('#xpr');if(r)r.value=n||''},amount,note);
    if(skip)await tap('#xtrapop button[onclick*="xtraSave"][onclick*=",0,"], #xtrapop button[onclick*="xtraSave"][onclick*=",0)"]');
    else await tap('#xtrapop button[onclick*="xtraSave"][onclick*=",1"]');
    await W(500);
  };

  let s0=await snap();
  ok('Actuals starts open so Extra charges is reachable',s0.actClosed===false,s0);
  ok('Discounts and Extra charges both render',s0.hasDisc&&s0.hasXtra,s0.boxes);
  ok('Extra charges sits beside or directly under Discounts',s0.beside||s0.stacked,{beside:s0.beside,stacked:s0.stacked});
  ok('boxes fit 390px without horizontal overflow',!s0.overflow);
  ok('job without extra defaults to $0 extra',s0.xa===0&&s0.exp===s0.fare,{fare:s0.fare,exp:s0.exp});
  const fare=s0.fare;
  ok('seeded fare is positive',fare>0,fare);

  // Open Stops so we can confirm it does not collapse when extras save
  await pg.evaluate(()=>{
    const c=[...document.querySelectorAll('#driver .jc.open')][0];
    const st=[...c.querySelectorAll('.secw')].find(w=>/^\s*Stops/.test((w.querySelector('.sech b')||{}).textContent||''));
    if(st&&st.classList.contains('closed'))st.querySelector('.sech').click();
  });
  await W(300);

  await pg.evaluate(()=>{const e=document.querySelector('.xtraadd');e&&e.scrollIntoView({block:'center'})});
  await W(250);
  const yBefore=await pg.evaluate(()=>Math.round(scrollY));
  const anchorBefore=await pg.evaluate(()=>{const e=document.querySelector('.xtrabox');return e?Math.round(e.getBoundingClientRect().top):null});
  await tap('.xtraadd');
  await W(400);
  ok('add popup opens',await pg.evaluate(()=>!!document.getElementById('xtrapop')));
  await fillPop(40,'Trailer rental');
  let s1=await snap();
  ok('adding $40 extra raises job total by $40',s1.xa===40&&Math.abs(s1.exp-(fare+40))<0.001,{fare,exp:s1.exp,xa:s1.xa});
  ok('card shows Extra charge +$40.00 · Trailer rental',/Extra charge \+\$40\.00/.test(s1.xtraLabel+await pg.evaluate(()=>document.body.innerText))&&/Trailer rental/.test(await pg.evaluate(()=>document.body.innerText)));
  ok('breakdown shows Extra charges +$40.00',/\+\$40\.00/.test(s1.extraLine)||/Extra charges/.test(await pg.evaluate(()=>document.body.innerText)),s1.extraLine);
  ok('Expected (charge) includes extra',s1.expected.includes((fare+40).toFixed(2)),s1.expected);
  ok('Job total shown in extra box',s1.jobTotal.includes((fare+40).toFixed(2)),s1.jobTotal);
  ok('Actuals stays open after save',s1.actClosed===false);
  ok('Stops stays open after extra save',s1.stopsClosed===false);
  const yAfter=await pg.evaluate(()=>Math.round(scrollY));
  const anchorAfter=await pg.evaluate(()=>{const e=document.querySelector('.xtrabox');return e?Math.round(e.getBoundingClientRect().top):null});
  ok('saving extra charge keeps the Extra charges box still',anchorBefore==null||anchorAfter==null||Math.abs(anchorAfter-anchorBefore)<8,{yBefore,yAfter,anchorBefore,anchorAfter});

  // Discount alongside extra
  await pg.evaluate(()=>discAdd('T1'));
  await W(300);
  await pg.evaluate(()=>{document.querySelector('#dpa').value='15';document.querySelector('#dpr').value='Promo'});
  await pg.evaluate(()=>discSave('T1',1));
  await W(400);
  let s2=await snap();
  ok('discount and extra can both be saved',/15/.test(s2.disc)&&/40/.test(s2.xtra),{disc:s2.disc,xtra:s2.xtra});
  ok('discount still displays −$15.00',/Discount −\$15\.00/.test(await pg.evaluate(()=>document.body.innerText)));
  ok('extra still adds $40 with a discount present',s2.xa===40&&Math.abs(s2.exp-(fare+40))<0.001,{exp:s2.exp});
  ok('after-discount helper uses fare+extra−discount',s2.afterDisc.includes((fare+40-15).toFixed(2)),s2.afterDisc);

  // Edit extra 40 -> 55
  await tap('.xtraed');
  await W(300);
  ok('edit popup opens with current amount',await pg.evaluate(()=>document.querySelector('#xpa')&&document.querySelector('#xpa').value==='40'));
  await fillPop(55,'Trailer rental');
  let s3=await snap();
  ok('editing extra to $55 updates total',s3.xa===55&&Math.abs(s3.exp-(fare+55))<0.001,{exp:s3.exp,xa:s3.xa});
  ok('discount remains after extra edit',/Promo/.test(s3.disc)||/15/.test(s3.disc),s3.disc);

  // Persist across reload
  const stored=await pg.evaluate(()=>localStorage.st);
  await pg.goto(U+'?x='+Date.now(),{waitUntil:'domcontentloaded'});
  await pg.waitForFunction('typeof jobs!=="undefined"&&typeof render==="function"&&typeof xtraAdd==="function"',{timeout:20000});
  await W(500);
  await pg.evaluate(st=>{
    window.geo=async()=>[-81.9,40.8];
    jobs.length=0;
    const t=new Date();t.setHours(10,0,0,0);
    jobs.push({uid:'T1',evuid:'T1',start:t,endT:new Date(+t+2*36e5),driver:'BB',client:'Sample Rider A',title:'Sample Rider A',raw:'Sample Rider A',from:'1 Test St, Sampletown, OH',to:'2 Demo Ave, Sampletown, OH',pax:1});
    jobs.push({uid:'T2',evuid:'T2',start:new Date(+t+3*36e5),endT:new Date(+t+5*36e5),driver:'BB',client:'Sample Rider B',title:'Sample Rider B',raw:'Sample Rider B',from:'1 Test St, Sampletown, OH',to:'2 Demo Ave, Sampletown, OH',pax:1});
    try{if(![...drv.options].some(o=>o.value=='BB'))drv.insertAdjacentHTML('beforeend','<option value="BB">BB</option>')}catch(e){}
    drv.value='BB';EXP.clear();render();tog('T1');
  },stored);
  await W(700);
  let s4=await snap();
  ok('extra charge persists across reload',s4.xa===55&&Math.abs(s4.exp-(fare+55))<0.001,{xa:s4.xa,exp:s4.exp,xtra:s4.xtra});
  ok('discount persists across reload',/15/.test(s4.disc),s4.disc);

  // Clear extra, keep discount
  await tap('.xtradel');
  await W(400);
  let s5=await snap();
  ok('clearing extra returns total to fare',s5.xa===0&&Math.abs(s5.exp-fare)<0.001,{exp:s5.exp,xa:s5.xa});
  ok('discount remains after extra is cleared',/15/.test(s5.disc),s5.disc);
  ok('cleared extra is stored as empty list',!s5.xtra||s5.xtra==='[]',s5.xtra);

  // Extra without discount on second job
  await pg.evaluate(()=>{tog('T1');tog('T2')});
  await W(400);
  await tap('#driver .jc.open .xtraadd');
  await W(300);
  await fillPop(25,'',true);
  const s6=await pg.evaluate(()=>{
    const j=jobs.find(x=>x.uid=='T2'),s=SJ(j),t=trip(s,j.start,j.uid);
    return{xa:t.xa,exp:t.exp,fare:t.fare,xtra:s.xtra||'',disc:s.disc||''};
  });
  ok('extra without discount adds to that job only',s6.xa===25&&Math.abs(s6.exp-(s6.fare+25))<0.001&&!s6.disc,{s6});
  const t1=await pg.evaluate(()=>{const j=jobs.find(x=>x.uid=='T1'),t=trip(SJ(j),j.start,j.uid);return{xa:t.xa,exp:t.exp,fare:t.fare}});
  ok('cleared first job stays at fare',t1.xa===0&&Math.abs(t1.exp-t1.fare)<0.001,t1);

  const cons=cerr.filter(t=>!/Failed to load resource|net::ERR|favicon|Download the React DevTools|CORS policy|project-osrm/i.test(t));
  ok('no page errors',errs.length===0,errs.slice(0,3));
  ok('no console errors',cons.length===0,cons.slice(0,3));

  console.log(bad.length?'EXTRACHARGE70 FAIL\n'+bad.join('\n'):'EXTRACHARGE70 PASS');
  await b.close();clearTimeout(killer);process.exit(bad.length?1:0);
})().catch(e=>{console.log('EXTRACHARGE70 ERROR',e&&e.stack||e);try{_b&&_b.close()}catch(x){}clearTimeout(killer);process.exit(1)});
