// node tests/browser/persist72.js
// Inline edits and in-card saves survive reload and calendar refresh.
// Moving the form in and out of a card must not lose a New job draft or mid-edit values.
const p = require('puppeteer-core');
const U = process.env.U || 'http://127.0.0.1:8812/index.html';
const W = ms => new Promise(r => setTimeout(r, ms));
let _b;
const killer = setTimeout(() => { console.log('PERSIST72 TIMEOUT'); try { _b && _b.close(); } catch (e) {} process.exit(2); }, 120000);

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
  pg.on('dialog', d => d.accept().catch(() => {}));
  const bad = [];
  const ok = (n, pass, info) => { console.log(n, pass ? 'ok' : 'FAIL', info != null && !pass ? JSON.stringify(info) : ''); if (!pass) bad.push(n); };

  const boot = async () => {
    await pg.goto(U + '?x=' + Date.now(), { waitUntil: 'domcontentloaded' });
    await pg.waitForFunction('typeof jobs!=="undefined"&&typeof render==="function"&&typeof editJob==="function"', { timeout: 20000 });
    await W(700);
  };
  await boot();

  const seed = async () => {
    await pg.evaluate(() => {
      window.geo = async () => [-81.9, 40.8];
      jobs.length = 0;
      try { LS.st = '{}'; LS.saved = '{}'; delete LS.draft; } catch (e) {}
      const t = new Date(); t.setHours(10, 0, 0, 0);
      jobs.push({ uid: 'APP1', evuid: 'APP1', cal: 'App', appSaved: 1, start: new Date(t), endT: new Date(+t + 2 * 36e5), driver: 'BB', client: 'Sample Local', title: 'Sample Local', raw: 'Sample Local', from: '1 Test St, Sampletown, OH', to: '2 Demo Ave, Sampletown, OH', pax: 2, vehicle: 'Ford Van' });
      jobs.push({ uid: 'CAL1', evuid: 'CAL1', cal: 'BB', inProton: 1, start: new Date(+t + 3 * 36e5), endT: new Date(+t + 5 * 36e5), driver: 'BB', client: 'Sample Calendar', title: 'Sample Calendar', raw: 'Sample Calendar', from: '3 Test St, Sampletown, OH', to: '4 Demo Ave, Sampletown, OH', pax: 1, vehicle: 'Ford Van' });
      try { if (![...drv.options].some(o => o.value == 'BB')) drv.insertAdjacentHTML('beforeend', '<option value="BB">BB</option>'); } catch (e) {}
      try { if (![...drv.options].some(o => o.value == 'Jared')) drv.insertAdjacentHTML('beforeend', '<option value="Jared">Jared</option>'); } catch (e) {}
      EXP.clear(); EXP.add('APP1'); render();
    });
    await W(400);
    await pg.evaluate(() => {
      const c = document.querySelector('#driver .jc.open');
      if (!c) return;
      [...c.querySelectorAll('.secw.closed')].forEach(w => w.querySelector('.sech').click());
    });
    await W(200);
  };
  await seed();

  const editPencil = async (stay, fill) => {
    for (let i = 0; i < 4; i++) {
      await pg.evaluate(s => { const b = document.querySelector('.ied[data-stay="' + s + '"]'); if (b) b.click(); }, stay);
      await W(200);
      if (await pg.evaluate(() => !!document.querySelector('.iedbox'))) break;
    }
    const opened = await pg.evaluate(() => !!document.querySelector('.iedbox'));
    if (!opened) throw new Error('editor did not open for ' + stay);
    await pg.evaluate(fill);
    await pg.evaluate(() => document.querySelector('.iedbox .iedsave').click());
    await W(350);
  };

  await editPencil('APP1:start', () => { document.querySelector('.iedbox input[type=time]').value = '11:15'; });
  await pg.evaluate(() => { EXP.clear(); EXP.add('APP1'); render(); });
  await W(250);
  await pg.evaluate(() => { const c = document.querySelector('#driver .jc.open'); if (c) [...c.querySelectorAll('.secw.closed')].forEach(w => w.querySelector('.sech').click()); });
  await W(150);
  await editPencil('APP1:driver', () => { document.querySelector('.iedbox select').value = 'Jared'; });

  await pg.evaluate(() => { EXP.clear(); EXP.add('CAL1'); render(); });
  await W(300);
  await editPencil('CAL1:end', () => { document.querySelector('.iedbox input[type=time]').value = '16:40'; });
  await pg.evaluate(() => { EXP.clear(); EXP.add('CAL1'); render(); });
  await W(250);
  await pg.evaluate(() => { const c = document.querySelector('#driver .jc.open'); if (c) [...c.querySelectorAll('.secw.closed')].forEach(w => w.querySelector('.sech').click()); });
  await W(150);
  await editPencil('CAL1:pax', () => { document.querySelector('.iedbox input').value = '3'; });

  const saved = await pg.evaluate(() => {
    const S = JSON.parse(LS.saved || '{}');
    const T = JSON.parse(LS.st || '{}');
    return {
      localStart: S.APP1 && S.APP1.start,
      localDrv: S.APP1 && S.APP1.driver,
      calPax: S.CAL1 && S.CAL1.pax,
      calPe: T.CAL1 && T.CAL1.pe,
    };
  });
  ok('local inline edit wrote saved job', saved.localDrv === 'Jared' && /T11:15:|T15:15:|T16:15:/.test(saved.localStart || ''), saved);
  ok('calendar inline edit wrote saved overlay', +saved.calPax === 3 && !!saved.calPe, saved);

  // Calendar refresh: feed comes back with the original values; saved overlay must win.
  const refreshed = await pg.evaluate(() => {
    const t = new Date(); t.setHours(10, 0, 0, 0);
    jobs.length = 0;
    jobs.push({ uid: 'CAL1', evuid: 'CAL1', cal: 'BB', inProton: 1, start: new Date(+t + 3 * 36e5), endT: new Date(+t + 5 * 36e5), driver: 'BB', client: 'Sample Calendar', title: 'Sample Calendar', raw: 'Sample Calendar', from: '3 Test St, Sampletown, OH', to: '4 Demo Ave, Sampletown, OH', pax: 1, vehicle: 'Ford Van' });
    jobs.push({ uid: 'APP1', evuid: 'APP1', cal: 'App', appSaved: 1, start: new Date(t), endT: new Date(+t + 2 * 36e5), driver: 'BB', client: 'Sample Local', title: 'Sample Local', raw: 'Sample Local', from: '1 Test St, Sampletown, OH', to: '2 Demo Ave, Sampletown, OH', pax: 2, vehicle: 'Ford Van' });
    mergeSaved();
    const cal = jobs.find(j => j.evuid === 'CAL1' || j.uid === 'CAL1');
    const loc = jobs.find(j => j.uid === 'APP1' || j.evuid === 'APP1');
    return { calPax: cal && cal.pax, calDriver: cal && cal.driver, locDriver: loc && loc.driver, locHour: loc && loc.start && loc.start.getHours(), pe: (SJ(cal) || {}).pe };
  });
  ok('calendar refresh keeps inline edits', +refreshed.calPax === 3 && !!refreshed.pe, refreshed);
  ok('local job keeps inline edits after refresh', refreshed.locDriver === 'Jared' && refreshed.locHour === 11, refreshed);

  // In-card save on the local job
  await pg.evaluate(() => { EXP.clear(); EXP.add('APP1'); render(); });
  await W(300);
  await pg.evaluate(() => {
    const c = document.querySelector('#driver .jc.open');
    const a = [...c.querySelectorAll('.secw')].find(x => /Actions/.test((x.querySelector('.sech b') || {}).textContent || ''));
    if (a && a.classList.contains('closed')) a.querySelector('.sech').click();
    [...c.querySelectorAll('button')].find(b => b.textContent.trim() === 'Edit').click();
  });
  await W(400);
  await pg.evaluate(() => { document.getElementById('nc').value = 'Sample Local Edited'; });
  await pg.evaluate(() => saveJob());
  await W(600);
  const inCard = await pg.evaluate(() => ({ client: (jobs.find(j => j.uid === 'APP1' || j.evuid === 'APP1') || {}).client, saved: (JSON.parse(LS.saved || '{}').APP1 || {}).client }));
  ok('in-card save updates the local job', inCard.client === 'Sample Local Edited' && inCard.saved === 'Sample Local Edited', inCard);

  // Reload: storage survives, then the app can rebuild from saved jobs.
  const beforeReload = await pg.evaluate(() => ({ saved: LS.saved, st: LS.st }));
  await boot();
  const afterReload = await pg.evaluate(prev => {
    LS.saved = prev.saved; LS.st = prev.st;
    jobs.length = 0;
    mergeSaved();
    const loc = jobs.find(j => j.evuid === 'APP1');
    const cal = jobs.find(j => j.evuid === 'CAL1');
    return { locDriver: loc && loc.driver, locClient: loc && loc.client, locHour: loc && loc.start && new Date(loc.start).getHours(), calPax: cal && cal.pax, pe: cal && (JSON.parse(LS.st || '{}').CAL1 || {}).pe };
  }, beforeReload);
  ok('reload keeps local inline and in-card saves', afterReload.locDriver === 'Jared' && afterReload.locClient === 'Sample Local Edited' && afterReload.locHour === 11, afterReload);
  ok('reload keeps calendar inline edits', +afterReload.calPax === 3 && !!afterReload.pe, afterReload);

  // New job draft survives card edit, tab switch, and re-render.
  await seed();
  await pg.evaluate(() => {
    show('newjob');
    try { cancelEdit(); formReset(); } catch (e) {}
    nc.value = 'Draft Rider';
    const pk = document.querySelector('#pks input');
    if (pk) pk.value = '9 Draft St, Sampletown, OH';
    draftSave();
  });
  await W(500);
  const draft0 = await pg.evaluate(() => LS.draft || '');
  ok('draft saved', /Draft Rider/.test(draft0), draft0.slice(0, 80));

  await pg.evaluate(() => { show('driver'); EXP.clear(); EXP.add('CAL1'); render(); });
  await W(300);
  await pg.evaluate(() => {
    const c = document.querySelector('#driver .jc.open');
    const a = [...c.querySelectorAll('.secw')].find(x => /Actions/.test((x.querySelector('.sech b') || {}).textContent || ''));
    if (a && a.classList.contains('closed')) a.querySelector('.sech').click();
    [...c.querySelectorAll('button')].find(b => b.textContent.trim() === 'Edit').click();
  });
  await W(400);
  await pg.evaluate(() => { document.getElementById('nc').value = 'Calendar Mid Edit'; });
  await pg.evaluate(() => { renderQuiet(); });
  await W(300);
  const mid = await pg.evaluate(() => ({
    inCard: !!document.querySelector('#driver .cardedit #newjob'),
    nc: document.getElementById('nc').value,
    draft: LS.draft || '',
  }));
  ok('re-render mid card edit keeps the form value', mid.inCard && mid.nc === 'Calendar Mid Edit', mid);
  ok('re-render mid card edit does not overwrite the draft', /Draft Rider/.test(mid.draft), mid.draft.slice(0, 80));

  await pg.evaluate(() => { show('owner'); });
  await W(250);
  await pg.evaluate(() => { show('driver'); });
  await W(350);
  const back = await pg.evaluate(() => ({
    inCard: !!document.querySelector('#driver .cardedit #newjob'),
    nc: (document.getElementById('nc') || {}).value,
    draft: LS.draft || '',
  }));
  ok('tab switch mid card edit keeps the form', back.nc === 'Calendar Mid Edit' && /Draft Rider/.test(back.draft), back);

  await pg.evaluate(() => { try { cancelEdit(); } catch (e) {} });
  await W(200);
  await pg.evaluate(() => { show('newjob'); try { draftLoad(); } catch (e) {} });
  await W(200);
  const restored = await pg.evaluate(() => ({ nc: nc.value, pk: (document.querySelector('#pks input') || {}).value, formHome: document.getElementById('newjob').parentNode.tagName }));
  ok('cancel card edit restores the New job draft', restored.nc === 'Draft Rider' && /9 Draft St/.test(restored.pk || ''), restored);
  ok('form returns home after card edit', restored.formHome === 'MAIN', restored);

  console.log(bad.length ? 'PERSIST72 FAIL ' + bad.join(', ') : 'PERSIST72 PASS');
  await b.close();
  clearTimeout(killer);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
