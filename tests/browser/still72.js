// node tests/browser/still72.js
// 390×844: discover in-place controls, exercise Done / toggles / add / inline edit / keyboard,
// and fail if the touched element moves. Made-up data only.
const p = require('puppeteer-core');
const U = process.env.U || 'http://127.0.0.1:8812/index.html';
const W = ms => new Promise(r => setTimeout(r, ms));
let _b;
const killer = setTimeout(() => { console.log('STILL72 TIMEOUT'); try { _b && _b.close(); } catch (e) {} process.exit(2); }, 180000);
const LIM = 8;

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
  await pg.waitForFunction('typeof jobs!=="undefined"&&typeof render==="function"', { timeout: 20000 });
  await W(1000);
  await pg.evaluate(() => {
    window.geo = async () => [-81.9, 40.8];
    jobs.length = 0;
    try { LS.st = '{}'; } catch (e) {}
    const t = new Date(); t.setHours(8, 0, 0, 0);
    for (let i = 0; i < 6; i++) {
      const s = new Date(+t + i * 80 * 60e3);
      jobs.push({ uid: 'T' + (i + 1), evuid: 'T' + (i + 1), start: s, endT: new Date(+s + 90 * 60e3), driver: 'BB', client: 'Sample Rider ' + (i + 1), title: 'Sample Rider ' + (i + 1), raw: 'Sample Rider ' + (i + 1), from: '1 Test St, Sampletown, OH', to: '2 Demo Ave, Sampletown, OH', pax: 1, vehicle: 'Ford Van' });
    }
    drv.value = 'BB'; EXP.clear(); EXP.add('T3'); render();
  });
  await W(700);

  const resetCard = async () => {
    await pg.evaluate(() => {
      document.querySelectorAll('.iedbox, #alarmdlg, #discpop, #xtrapop, #mergedlg').forEach(e => e.remove());
      try { if (window.CARD_EDIT) cancelEdit(); } catch (e) {}
      EXP.clear(); EXP.add('T3'); render();
      const card = document.querySelector('#driver .jc.open');
      if (!card) return;
      [...card.querySelectorAll('.secw.closed')].forEach(w => w.querySelector('.sech').click());
      const st = [...card.querySelectorAll('.secw')].find(w => /^\s*Stops/.test((w.querySelector('.sech b') || {}).textContent || ''));
      if (st && st.classList.contains('closed')) st.querySelector('.sech').click();
    });
    await W(250);
  };
  await resetCard();

  const discovered = await pg.evaluate(() => {
    const root = document.querySelector('#driver .jc.open');
    if (!root) return [];
    return [...root.querySelectorAll('button, .sech, .ied, input, select, textarea, summary')]
      .filter(el => el.offsetParent && !el.closest('a.navpill, a.homebar, header, nav'))
      .map(el => el.dataset.stay || el.getAttribute('aria-label') || el.placeholder || (el.textContent || '').trim().slice(0, 30));
  });
  ok('discovered in-place controls', discovered.length >= 10, discovered.length);

  const tapStay = async (name, sel) => {
    await resetCard();
    const before = await pg.evaluate(s => {
      const el = document.querySelector(s);
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { top: r.top, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, sel);
    if (!before) { ok(name + ' present', false, sel); return; }
    await W(50);
    const b2 = await pg.evaluate(s => {
      const el = document.querySelector(s);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, sel);
    await pg.touchscreen.tap(b2.x, b2.y);
    await W(500);
    const after = await pg.evaluate(s => {
      const el = document.querySelector(s);
      return el && el.getBoundingClientRect().height ? el.getBoundingClientRect().top : null;
    }, sel);
    ok(name + ' stays still', after != null && Math.abs(after - b2.top) <= LIM, { before: b2.top, after, move: after != null ? Math.abs(after - b2.top) : null });
  };

  await tapStay('start pencil', '#driver .jc.open .ied[data-stay="T3:start"]');
  await tapStay('end pencil', '#driver .jc.open .ied[data-stay="T3:end"]');
  await tapStay('driver pencil', '#driver .jc.open .ied[data-stay="T3:driver"]');
  await tapStay('Details toggle', '#driver .jc.open .secw .sech');
  await tapStay('Add pickup', '#driver .jc.open button[onclick*="csEd(\'T3\',\'pk\',-1"]');
  await resetCard();
  const splitBefore = await pg.evaluate(() => {
    const btn = document.querySelector('#driver .jc.open button[onclick*="splitAdd"]');
    if (!btn) return null;
    btn.scrollIntoView({ block: 'center' });
    const r = btn.getBoundingClientRect();
    return { top: r.top, x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  ok('Split job present', !!splitBefore);
  if (splitBefore) {
    await pg.touchscreen.tap(splitBefore.x, splitBefore.y);
    await W(500);
    const splitAfter = await pg.evaluate(() => {
      const legs = document.querySelector('#driver .jc.open .legs');
      return legs ? legs.getBoundingClientRect().top : null;
    });
    ok('Split job stays still', splitAfter != null && Math.abs(splitAfter - splitBefore.top) <= 16, { splitBefore, splitAfter });
  }

  // Done on pickup miles, including delayed settle
  await resetCard();
  const fieldSel = '#driver .jc.open input[placeholder="Pickup miles (note — not in the fare)"]';
  await pg.evaluate(s => { const el = document.querySelector(s); el.scrollIntoView({ block: 'center' }); el.focus(); el.value = '7'; el.dispatchEvent(new Event('input', { bubbles: true })); }, fieldSel);
  await W(150);
  const doneBefore = await pg.evaluate(s => document.querySelector(s).getBoundingClientRect().top, fieldSel);
  const doneBox = await pg.evaluate(s => {
    const el = document.querySelector(s);
    const btn = [...document.querySelectorAll('.fdone')].find(b => b.dataset.fk === fKey(el));
    if (!btn) return null;
    const r = btn.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, fieldSel);
  ok('Done button present', !!doneBox);
  if (doneBox) await pg.touchscreen.tap(doneBox.x, doneBox.y);
  await W(200);
  const doneMid = await pg.evaluate(s => { const el = document.querySelector(s); return el ? el.getBoundingClientRect().top : null; }, fieldSel);
  await W(1000);
  const doneLate = await pg.evaluate(s => { const el = document.querySelector(s); return el ? el.getBoundingClientRect().top : null; }, fieldSel);
  ok('Done keeps the field still', doneMid != null && Math.abs(doneMid - doneBefore) <= LIM, { doneBefore, doneMid });
  ok('Done stays still after delayed re-render', doneLate != null && Math.abs(doneLate - doneBefore) <= LIM, { doneBefore, doneLate });

  // keyboard close after Done
  await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await W(200);
  await resetCard();
  const miles = '#driver .jc.open input[placeholder="Miles actual (driven)"]';
  await pg.evaluate(s => { const el = document.querySelector(s); if (!el) return; el.scrollIntoView({ block: 'center' }); el.focus(); el.value = '16'; el.dispatchEvent(new Event('input', { bubbles: true })); }, miles);
  await W(80);
  await pg.setViewport({ width: 390, height: 480, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await W(200);
  const kb0 = await pg.evaluate(s => document.querySelector(s).getBoundingClientRect().top, miles);
  await pg.evaluate(() => { const b = document.querySelector('.fdone'); if (b) fdCommit(b); });
  await W(80);
  await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await W(400);
  const kb1 = await pg.evaluate(s => { const el = document.querySelector(s); return el ? { top: el.getBoundingClientRect().top, sy: scrollY, open: !!document.querySelector('#driver .jc.open') } : null; }, miles);
  ok('keyboard close after Done keeps the field still', kb1 && Math.abs(kb1.top - kb0) <= 20, { kb0, kb1 });

  // card Edit stays on the driver screen
  await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await resetCard();
  await pg.evaluate(() => {
    const c = document.querySelector('#driver .jc.open');
    const a = [...c.querySelectorAll('.secw')].find(x => /Actions/.test((x.querySelector('.sech b') || {}).textContent || ''));
    if (a && a.classList.contains('closed')) a.querySelector('.sech').click();
    const btn = [...c.querySelectorAll('button')].find(b => b.textContent.trim() === 'Edit');
    btn && btn.scrollIntoView({ block: 'center' });
    btn && btn.click();
  });
  await W(500);
  const ed = await pg.evaluate(() => ({
    driverHidden: document.getElementById('driver').classList.contains('hide'),
    inCard: !!document.querySelector('#driver .cardedit #newjob'),
    sy: scrollY,
    cardBottom: document.querySelector('#driver .jc.open') ? document.querySelector('#driver .jc.open').getBoundingClientRect().bottom : 0,
  }));
  ok('card Edit stays on the driver screen', !ed.driverHidden && ed.inCard, ed);
  ok('card Edit does not scroll to page top', ed.sy > 20 && ed.cardBottom > 0, ed);

  ok('no page errors', errs.length === 0, errs);
  console.log(bad.length ? 'STILL72 FAIL ' + bad.join(', ') : 'STILL72 PASS');
  await b.close();
  clearTimeout(killer);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
