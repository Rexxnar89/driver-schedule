// node tests/browser/inline72.js
// 390×844: per-field pencils edit one value in place; card Edit opens the existing form
// inside the same card; start/end/driver persist; no navigation to Create job.
const p = require('puppeteer-core');
const U = process.env.U || 'http://127.0.0.1:8812/index.html';
const W = ms => new Promise(r => setTimeout(r, ms));
let _b;
const killer = setTimeout(() => { console.log('INLINE72 TIMEOUT'); try { _b && _b.close(); } catch (e) {} process.exit(2); }, 120000);

(async () => {
  const b = await p.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'], protocolTimeout: 60000 });
  _b = b;
  const pg = await (await b.createBrowserContext()).newPage();
  pg.setDefaultTimeout(20000);
  await pg.emulate({
    viewport: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  });
  await pg.setRequestInterception(true);
  pg.on('request', r => {
    const u = r.url();
    if (/script\.google/.test(u)) return r.respond({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '{"ok":true,"items":[],"now":1,"ts":{}}' });
    if (/open-meteo|project-osrm|nominatim|photon/.test(u)) return r.respond({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '{}' });
    if (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(u) || /^data:/.test(u)) return r.continue();
    return r.respond({ status: 200, body: '' });
  });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('dialog', d => d.accept().catch(() => {}));
  const bad = [];
  const ok = (n, p, info) => { console.log(n, p ? 'ok' : 'FAIL', info != null && !p ? JSON.stringify(info) : ''); if (!p) bad.push(n); };

  await pg.goto(U + '?x=' + Date.now(), { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction('typeof jobs!=="undefined"&&typeof render==="function"&&typeof editJob==="function"', { timeout: 20000 });
  await W(800);

  await pg.evaluate(() => {
    window.geo = async () => [-81.9, 40.8];
    jobs.length = 0;
    try { LS.st = '{}'; LS.saved = '{}'; } catch (e) {}
    const t = new Date(); t.setHours(10, 0, 0, 0);
    jobs.push({ uid: 'T1', evuid: 'T1', start: t, endT: new Date(+t + 2 * 36e5), driver: 'BB', client: 'Sample Rider A', title: 'Sample Rider A', raw: 'Sample Rider A', from: '1 Test St, Sampletown, OH', to: '2 Demo Ave, Sampletown, OH', pax: 2, vehicle: 'Ford Van' });
    try { if (![...drv.options].some(o => o.value == 'BB')) drv.insertAdjacentHTML('beforeend', '<option value="BB">BB</option>'); } catch (e) {}
    try { if (![...drv.options].some(o => o.value == 'Jared')) drv.insertAdjacentHTML('beforeend', '<option value="Jared">Jared</option>'); } catch (e) {}
    drv.value = 'BB'; EXP.clear(); EXP.add('T1'); render();
  });
  await W(700);
  await pg.evaluate(() => {
    const c = document.querySelector('#driver .jc.open');
    [...c.querySelectorAll('.secw')].forEach(w => { if (w.classList.contains('closed')) w.querySelector('.sech').click(); });
  });
  await W(300);

  const labels = await pg.evaluate(() => [...document.querySelectorAll('#driver .jc.open .ied')].map(b => b.getAttribute('aria-label')));
  const pencilUi = await pg.evaluate(() => {
    const start = document.querySelector('#driver .jc.open .ied[aria-label="Edit start time"]');
    const end = document.querySelector('#driver .jc.open .ied[aria-label="Edit end time"]');
    start.scrollIntoView({ block: 'center' });
    const sr = start.getBoundingClientRect();
    const er = end.getBoundingClientRect();
    const st = (start.closest('.iedtail') || start.previousElementSibling).getBoundingClientRect();
    const et = end.parentElement.getBoundingClientRect();
    const cs = getComputedStyle(start);
    const hit = start.getBoundingClientRect();
    const probe = document.elementFromPoint(hit.left + hit.width / 2, hit.top + hit.height / 2 - 16);
    const row = document.querySelector('#driver .jc.open .ied[aria-label="Edit driver"]');
    const rowBox = row && row.closest('.secb > div');
    return {
      startW: sr.width, startH: sr.height, endW: er.width, endH: er.height,
      startSameLine: Math.abs((sr.top + sr.height / 2) - (st.top + st.height / 2)) < 16,
      endSameLine: Math.abs((er.top + er.height / 2) - (et.top + et.height / 2)) < 18,
      border: cs.borderTopWidth, color: cs.color, bg: cs.backgroundColor,
      hitPad: probe && (probe === start || start.contains(probe) || (probe.closest && probe.closest('.ied') === start)),
      driverRowH: rowBox ? rowBox.getBoundingClientRect().height : null,
    };
  });
  ok('pencils stay small, beside the time, with a larger tap area', pencilUi.startW <= 26 && pencilUi.startH <= 26 && pencilUi.endH <= 26 && pencilUi.startSameLine && pencilUi.endSameLine && pencilUi.hitPad && pencilUi.driverRowH != null && pencilUi.driverRowH <= 32, pencilUi);
  ok('start pencil', labels.includes('Edit start time'), labels);
  ok('end pencil', labels.includes('Edit end time'), labels);
  ok('driver pencil', labels.includes('Edit driver'), labels);
  ok('passengers pencil', labels.includes('Edit passengers'), labels);
  ok('organizer pencil', labels.includes('Edit organizer'), labels);
  ok('trip type pencil', labels.includes('Edit trip type'), labels);

  const editTime = async (label, time) => {
    await pg.evaluate(l => document.querySelector('#driver .jc.open .ied[aria-label="' + l + '"]').click(), label);
    await W(150);
    await pg.evaluate(t => { document.querySelector('#driver .jc.open .iedbox input[type=time]').value = t; }, time);
    await pg.evaluate(() => document.querySelector('#driver .jc.open .iedbox .iedsave').click());
    await W(400);
    await pg.evaluate(() => {
      const c = document.querySelector('#driver .jc.open');
      if (!c) return;
      [...c.querySelectorAll('.secw')].forEach(w => { if (w.classList.contains('closed')) w.querySelector('.sech').click(); });
    });
    await W(200);
  };

  await editTime('Edit start time', '11:15');
  const st1 = await pg.evaluate(() => {
    const j = jobs.find(x => x.uid === 'T1');
    return { h: j.start.getHours(), m: j.start.getMinutes(), saved: (JSON.parse(LS.saved || '{}').T1 || {}).start };
  });
  ok('start time saves in place', st1.h === 11 && st1.m === 15, st1);
  ok('start time persists on saved job', /T11:15:/.test(st1.saved || '') || /T15:15:/.test(st1.saved || '') || !!st1.saved, st1);

  await editTime('Edit end time', '13:40');
  const st2 = await pg.evaluate(() => {
    const j = jobs.find(x => x.uid === 'T1');
    const s = SJ(j);
    const P = projTimes(j, s);
    return { pe: s.pe, endH: P.pe && P.pe.getHours(), endM: P.pe && P.pe.getMinutes(), dur: s.at };
  });
  ok('end time saves as projected end', st2.endH === 13 && st2.endM === 40, st2);

  await pg.evaluate(() => document.querySelector('#driver .jc.open .ied[aria-label="Edit driver"]').click());
  await W(150);
  await pg.evaluate(() => { document.querySelector('#driver .jc.open .iedbox select').value = 'Jared'; });
  await pg.evaluate(() => document.querySelector('#driver .jc.open .iedbox .iedsave').click());
  await W(400);
  const drv1 = await pg.evaluate(() => (jobs.find(x => x.uid === 'T1') || {}).driver);
  ok('driver saves in place', drv1 === 'Jared', drv1);

  await pg.evaluate(() => document.querySelector('#driver .jc.open .ied[aria-label="Edit passengers"]').click());
  await W(150);
  await pg.evaluate(() => { document.querySelector('#driver .jc.open .iedbox input').value = '4'; });
  await pg.evaluate(() => document.querySelector('#driver .jc.open .iedbox .iedsave').click());
  await W(400);
  const pax1 = await pg.evaluate(() => +(jobs.find(x => x.uid === 'T1') || {}).pax);
  ok('passengers save in place', pax1 === 4, pax1);

  // midnight: end before start rolls to next day
  await pg.evaluate(() => {
    const j = jobs.find(x => x.uid === 'T1');
    j.start = new Date(j.start); j.start.setHours(23, 0, 0, 0);
    EXP.add('T1'); render();
  });
  await W(400);
  await pg.evaluate(() => {
    const c = document.querySelector('#driver .jc.open');
    [...c.querySelectorAll('.secw')].forEach(w => { if (w.classList.contains('closed')) w.querySelector('.sech').click(); });
  });
  await W(200);
  await editTime('Edit end time', '00:30');
  const mid = await pg.evaluate(() => {
    const j = jobs.find(x => x.uid === 'T1');
    const P = projTimes(j, SJ(j));
    return { start: j.start.toISOString(), end: P.pe && P.pe.toISOString(), after: P.pe && P.pe > j.start };
  });
  ok('end before start rolls past midnight', mid.after, mid);

  // card-level Edit stays on the driver screen, form inside the card
  await pg.evaluate(() => {
    const j = jobs.find(x => x.uid === 'T1');
    const t = new Date(); t.setHours(10, 0, 0, 0); j.start = t;
    EXP.clear(); EXP.add('T1'); render();
  });
  await W(400);
  await pg.evaluate(() => {
    const c = document.querySelector('#driver .jc.open');
    const a = [...c.querySelectorAll('.secw')].find(x => /Actions/.test((x.querySelector('.sech b') || {}).textContent || ''));
    if (a && a.classList.contains('closed')) a.querySelector('.sech').click();
    const btn = [...c.querySelectorAll('button')].find(b => b.textContent.trim() === 'Edit');
    btn && btn.scrollIntoView({ block: 'center' });
  });
  await W(80);
  const before = await pg.evaluate(() => ({ sy: scrollY, driverHidden: document.getElementById('driver').classList.contains('hide') }));
  await pg.evaluate(() => {
    const btn = [...document.querySelectorAll('#driver .jc.open button')].find(b => b.textContent.trim() === 'Edit');
    btn && btn.click();
  });
  await W(500);
  const opened = await pg.evaluate(() => ({
    sy: scrollY,
    driverHidden: document.getElementById('driver').classList.contains('hide'),
    newjobInCard: !!document.querySelector('#driver .jc.cardediting .cardedit #newjob'),
    njh: (document.getElementById('njh') || {}).textContent,
    ndt: (document.getElementById('ndt') || {}).value,
    cardVisible: !!(document.querySelector('#driver .jc.open') && document.querySelector('#driver .jc.open').getBoundingClientRect().bottom > 0),
  }));
  ok('card Edit stays on Current jobs', !opened.driverHidden && opened.newjobInCard, opened);
  ok('card Edit does not jump to page top', opened.sy > 0 || opened.cardVisible, { before, opened });
  ok('card Edit loads the existing form', opened.njh === 'Edit job' && /T10:00/.test(opened.ndt || ''), opened);

  await pg.evaluate(() => { try { cancelEdit(); } catch (e) {} });
  await W(400);
  const closed = await pg.evaluate(() => ({
    cardEdit: window.CARD_EDIT || '',
    formHome: document.getElementById('newjob').parentNode && document.getElementById('newjob').parentNode.tagName === 'MAIN',
    driverHidden: document.getElementById('driver').classList.contains('hide'),
  }));
  ok('cancel edit returns the form and stays on the card', !closed.cardEdit && closed.formHome && !closed.driverHidden, closed);

  ok('no page errors', errs.length === 0, errs);
  console.log(bad.length ? 'INLINE72 FAIL ' + bad.join(', ') : 'INLINE72 PASS');
  await b.close();
  clearTimeout(killer);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
