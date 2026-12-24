// node tests/browser/stopsdone70.js
// 390px: expanded Stops stays open across list rebuilds; tapping ✓ Done saves without a jump,
// including a 12px finger wobble that used to swallow the click.
const p = require('puppeteer-core');
const U = process.env.U || 'http://127.0.0.1:8812/index.html';
const W = ms => new Promise(r => setTimeout(r, ms));
let _b;
const killer = setTimeout(() => { console.log('STOPSDONE70 TIMEOUT'); try { _b && _b.close(); } catch (e) {} process.exit(2); }, 180000);

const stopsInfo = () => {
  const c = [...document.querySelectorAll('#driver .jc.open')][0];
  const st = c && [...c.querySelectorAll('.secw')].find(w => /^\s*Stops/.test((w.querySelector('.sech b') || {}).textContent || ''));
  const hd = st && st.querySelector('.sech');
  return {
    closed: st ? st.classList.contains('closed') : null,
    h: st ? Math.round(st.getBoundingClientRect().height) : 0,
    top: hd ? Math.round(hd.getBoundingClientRect().top) : null,
    sy: Math.round(scrollY),
  };
};

(async () => {
  const b = await p.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'], protocolTimeout: 120000 });
  _b = b;
  const pg = await (await b.createBrowserContext()).newPage();
  pg.setDefaultTimeout(30000);
  await pg.emulate({
    viewport: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  });
  await pg.setRequestInterception(true);
  pg.on('request', r => {
    const u = r.url();
    if (/script\.google/.test(u)) return r.respond({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '{"ok":true,"items":[],"now":1,"ts":{}}' });
    if (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(u) || /^data:/.test(u)) return r.continue();
    return r.respond({ status: 200, body: '' });
  });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('dialog', d => d.accept().catch(() => {}));
  await pg.goto(U + '?x=' + Date.now(), { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction('typeof jobs!=="undefined"&&typeof render==="function"', { timeout: 20000 });
  await W(600);
  await pg.evaluate(() => {
    window.geo = async () => [-81.9, 40.8];
    jobs.length = 0;
    const t = new Date(); t.setHours(10, 0, 0, 0);
    jobs.push({ uid: 'T1', evuid: 'T1', start: t, endT: new Date(+t + 36e5), driver: 'BB', client: 'Sample Rider A', title: 'Sample Rider A', raw: 'Sample Rider A', from: '1 Test St, Sampletown, OH', to: '2 Demo Ave, Sampletown, OH', pax: 1 });
    try { if (![...drv.options].some(o => o.value == 'BB')) drv.insertAdjacentHTML('beforeend', '<option value="BB">BB</option>'); } catch (e) {}
    drv.value = 'BB'; EXP.clear(); render(); tog('T1');
  });
  await W(800);

  const bad = [];
  const ok = (n, p) => { console.log(n, p ? 'ok' : 'FAIL'); if (!p) bad.push(n); };

  const start = await pg.evaluate(stopsInfo);
  ok('Stops starts collapsed', start.closed === true);

  await pg.evaluate(() => {
    const c = [...document.querySelectorAll('#driver .jc.open')][0];
    const st = [...c.querySelectorAll('.secw')].find(w => /^\s*Stops/.test((w.querySelector('.sech b') || {}).textContent || ''));
    st.querySelector('.sech').scrollIntoView({ block: 'center' });
    st.querySelector('.sech').click();
  });
  await W(250);
  const opened = await pg.evaluate(stopsInfo);
  ok('Stops expands on tap', opened.closed === false && opened.h > 100);

  const rebuilds = [
    ['renderQuiet', () => renderQuiet()],
    ['route estimate rebuild', () => { JR.T1 = { k: 'x', paid: 12.3, rt: 20.1 }; renderQuiet(); }],
    ['setSt miles', () => setSt('T1', 'mi', '22')],
    ['saveCard', () => saveCard('T1')],
  ];
  for (const [name, fn] of rebuilds) {
    await pg.evaluate(fn);
    await W(400);
    const after = await pg.evaluate(stopsInfo);
    ok('Stops stays open after ' + name, after.closed === false && after.h > 100);
  }

  // Natural background: wait for route/quiet rebuilds
  await W(2500);
  const idle = await pg.evaluate(stopsInfo);
  ok('Stops stays open after idle rebuilds', idle.closed === false && idle.h > 100);

  const focusPickup = async () => {
    await pg.evaluate(() => {
      const c = [...document.querySelectorAll('#driver .jc.open')][0];
      const st = [...c.querySelectorAll('.secw')].find(w => /^\s*Stops/.test((w.querySelector('.sech b') || {}).textContent || ''));
      if (st && st.classList.contains('closed')) st.querySelector('.sech').click();
    });
    await W(200);
    const field = await pg.evaluate(() => {
      const inp = document.querySelector('#driver .jc.open input.loc');
      inp.scrollIntoView({ block: 'center' });
      const r = inp.getBoundingClientRect();
      return { x: r.left + 24, y: r.top + r.height / 2 };
    });
    await pg.touchscreen.tap(field.x, field.y);
    await W(350);
  };

  const tapDone = async (movePx) => {
    const box = await pg.evaluate(() => {
      const btn = document.querySelector('.fdone');
      if (!btn) return null;
      const r = btn.getBoundingClientRect();
      const hd = [...document.querySelectorAll('#driver .jc.open .secw')].find(w => /^\s*Stops/.test((w.querySelector('.sech b') || {}).textContent || ''));
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, sy: scrollY, top: hd ? hd.querySelector('.sech').getBoundingClientRect().top : null };
    });
    if (!box) return { noDone: true };
    if (movePx) {
      await pg.touchscreen.touchStart(box.x, box.y);
      await pg.touchscreen.touchMove(box.x + movePx, box.y);
      await pg.touchscreen.touchEnd();
    } else {
      await pg.touchscreen.tap(box.x, box.y);
    }
    await W(700);
    const after = await pg.evaluate(() => {
      const hd = [...document.querySelectorAll('#driver .jc.open .secw')].find(w => /^\s*Stops/.test((w.querySelector('.sech b') || {}).textContent || ''));
      return {
        sy: Math.round(scrollY),
        closed: hd ? hd.classList.contains('closed') : null,
        top: hd ? Math.round(hd.querySelector('.sech').getBoundingClientRect().top) : null,
        pk: (ST().T1 || {}).pk || '',
        doneStill: !!document.querySelector('.fdone'),
      };
    });
    // Keep the Stops header (what you were looking at) still. scrollY may change when the save
    // grows content above the fold; freezing scrollY is what used to shove the header down ~68px.
    return { box, after, jump: after.top != null && box.top != null ? Math.abs(after.top - box.top) : 99, syJump: Math.abs(after.sy - Math.round(box.sy)), headerMove: after.top != null && box.top != null ? Math.abs(after.top - box.top) : 99 };
  };

  const editLast = async (ch) => {
    await pg.evaluate(() => {
      const inp = document.querySelector('#driver .jc.open input.loc');
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });
    await pg.keyboard.press('Backspace');
    await pg.keyboard.type(ch, { delay: 20 });
    await W(150);
  };

  await focusPickup();
  await editLast('X');
  const d1 = await tapDone(0);
  ok('Done tap saves pickup', !d1.noDone && /Sampletown, OX$/.test(d1.after.pk || ''));
  ok('Done tap keeps Stops open', !d1.noDone && d1.after.closed === false);
  ok('Done tap removes the Done button', !d1.noDone && d1.after.doneStill === false);
  ok('Done tap does not jump', !d1.noDone && d1.jump <= 8);
  if (d1.noDone || d1.jump > 8 || !/OX$/.test((d1.after || {}).pk || '')) console.log('done tap detail', JSON.stringify(d1));

  await focusPickup();
  await editLast('Y');
  const d2 = await tapDone(12);
  ok('Done 12px wobble still saves', !d2.noDone && /Sampletown, OY$/.test(d2.after.pk || ''));
  ok('Done 12px wobble keeps Stops open', !d2.noDone && d2.after.closed === false);
  ok('Done 12px wobble removes the Done button', !d2.noDone && d2.after.doneStill === false);
  ok('Done 12px wobble does not jump', !d2.noDone && d2.jump <= 8);
  if (d2.noDone || !/OY$/.test((d2.after || {}).pk || '') || d2.jump > 8) console.log('done wobble detail', JSON.stringify(d2));

  // Collapse card and reopen: Stops starts collapsed again. A real pointerdown clears the scroll-click guard.
  await pg.touchscreen.tap(20, 20);
  await W(100);
  await pg.evaluate(() => tog('T1'));
  await W(250);
  await pg.evaluate(() => tog('T1'));
  await W(250);
  const reopened = await pg.evaluate(stopsInfo);
  ok('reopened card starts with Stops collapsed', reopened.closed === true);

  ok('no page errors', errs.length === 0);
  if (errs.length) console.log(errs);
  console.log(bad.length ? 'STOPSDONE70 FAIL ' + bad.join(', ') : 'STOPSDONE70 PASS');
  await b.close();
  clearTimeout(killer);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.log('STOPSDONE70 ERROR', e && e.stack || e); try { _b && _b.close(); } catch (x) {} clearTimeout(killer); process.exit(1); });
