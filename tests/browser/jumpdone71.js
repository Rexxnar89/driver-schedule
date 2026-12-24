// node tests/browser/jumpdone71.js
// 390×844: every job-card ✓ Done field saves on tap and 12px wobble, sibling fields keep
// their own Done, sections stay open, and the page does not jump. Made-up data only.
const p = require('puppeteer-core');
const U = process.env.U || 'http://127.0.0.1:8812/index.html';
const W = ms => new Promise(r => setTimeout(r, ms));
let _b;
const killer = setTimeout(() => { console.log('JUMPDONE71 TIMEOUT'); try { _b && _b.close(); } catch (e) {} process.exit(2); }, 180000);

(async () => {
  const b = await p.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'], protocolTimeout: 120000 });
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
    if (/open-meteo/.test(u)) return r.respond({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify({ hourly: { time: [], temperature_2m: [], weather_code: [], precipitation_probability: [], wind_gusts_10m: [], visibility: [] } }) });
    if (/project-osrm|nominatim|photon/.test(u)) return r.respond({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '{}' });
    if (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(u) || /^data:/.test(u)) return r.continue();
    return r.respond({ status: 200, body: '' });
  });
  const errs = [], cerr = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error' && !/CORS|Failed to load resource|ERR_FAILED|osrm|open-meteo|nominatim|photon/i.test(m.text())) cerr.push(m.text()); });
  pg.on('dialog', d => d.accept().catch(() => {}));

  const bad = [];
  const ok = (n, p, info) => { console.log(n, p ? 'ok' : 'FAIL', info != null && !p ? JSON.stringify(info) : ''); if (!p) bad.push(n); };

  await pg.goto(U + '?x=' + Date.now(), { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction('typeof jobs!=="undefined"&&typeof render==="function"&&typeof xtraAdd==="function"', { timeout: 20000 });
  await W(500);

  const seed = async () => {
    await pg.evaluate(() => {
      window.geo = async () => [-81.9, 40.8];
      jobs.length = 0;
      try { LS.st = '{}'; } catch (e) {}
      try { FED.clear(); FDR.clear(); } catch (e) {}
      document.querySelectorAll('.fdone').forEach(b => b.remove());
      const t = new Date(); t.setHours(10, 0, 0, 0);
      jobs.push({ uid: 'T1', evuid: 'T1', start: t, endT: new Date(+t + 2 * 36e5), driver: 'BB', client: 'Sample Rider A', title: 'Sample Rider A', raw: 'Sample Rider A', from: '1 Test St, Sampletown, OH', to: '2 Demo Ave, Sampletown, OH', pax: 1 });
      jobs.push({ uid: 'T2', evuid: 'T2', start: new Date(+t + 3 * 36e5), endT: new Date(+t + 5 * 36e5), driver: 'BB', client: 'Sample Rider B', title: 'Sample Rider B', raw: 'Sample Rider B', from: '3 Test St, Sampletown, OH', to: '4 Demo Ave, Sampletown, OH', pax: 1 });
      try { if (![...drv.options].some(o => o.value == 'BB')) drv.insertAdjacentHTML('beforeend', '<option value="BB">BB</option>'); } catch (e) {}
      drv.value = 'BB'; EXP.clear(); EXP.add('T1'); render();
    });
    await W(650);
    await pg.evaluate(() => {
      const c = document.querySelector('#driver .jc.open');
      if (!c) return;
      [...c.querySelectorAll('.secw')].forEach(w => { if (w.classList.contains('closed')) w.querySelector('.sech').click(); });
    });
    await W(200);
  };

  const tapSel = async (sel) => {
    const found = await pg.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return false;
      el.scrollIntoView({ block: 'center' });
      return true;
    }, sel);
    if (!found) return false;
    await W(80);
    const box = await pg.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + Math.min(28, Math.max(8, r.width / 2)), y: r.top + r.height / 2 };
    }, sel);
    if (!box) return false;
    await pg.touchscreen.tap(box.x, box.y);
    await W(260);
    return true;
  };

  const tapDoneFor = async (sel, wobble) => {
    const box = await pg.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const k = typeof fKey === 'function' ? fKey(el) : '';
      const g = el.closest('.dtp');
      let btn = null;
      if (g) btn = g.querySelector('.fdone');
      if (!btn && k) btn = [...document.querySelectorAll('.fdone')].find(b => b.dataset.fk === k);
      if (!btn) btn = el.parentNode && el.parentNode.querySelector('.fdone');
      if (!btn) return null;
      btn.scrollIntoView({ block: 'center' });
      const r = btn.getBoundingClientRect();
      const card = document.querySelector('#driver .jc.open');
      const stops = card && [...card.querySelectorAll('.secw')].find(w => /^\s*Stops/.test((w.querySelector('.sech b') || {}).textContent || ''));
      return {
        x: r.left + r.width / 2, y: r.top + r.height / 2,
        sy: scrollY, elTop: el.getBoundingClientRect().top,
        stopsClosed: stops ? stops.classList.contains('closed') : null,
        h: r.height,
      };
    }, sel);
    if (!box) return { noDone: true };
    await W(40);
    const box2 = await pg.evaluate((s) => {
      const el = document.querySelector(s);
      const k = typeof fKey === 'function' ? fKey(el) : '';
      const g = el.closest('.dtp');
      let btn = g && g.querySelector('.fdone');
      if (!btn && k) btn = [...document.querySelectorAll('.fdone')].find(b => b.dataset.fk === k);
      if (!btn) return null;
      const r = btn.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, sy: scrollY, elTop: el.getBoundingClientRect().top };
    }, sel);
    const t = box2 || box;
    if (wobble) {
      await pg.touchscreen.touchStart(t.x, t.y);
      await pg.touchscreen.touchMove(t.x + wobble, t.y);
      await pg.touchscreen.touchEnd();
    } else {
      await pg.touchscreen.tap(t.x, t.y);
    }
    await W(550);
    const after = await pg.evaluate((s) => {
      const card = document.querySelector('#driver .jc.open');
      const stops = card && [...card.querySelectorAll('.secw')].find(w => /^\s*Stops/.test((w.querySelector('.sech b') || {}).textContent || ''));
      const el = document.querySelector(s);
      const k = el && typeof fKey === 'function' ? fKey(el) : '';
      const still = k ? [...document.querySelectorAll('.fdone')].some(b => b.dataset.fk === k || (b.dataset.grp && el.closest('.dtp') && b.closest('.dtp') === el.closest('.dtp'))) : !!document.querySelector('.fdone');
      return { sy: Math.round(scrollY), elTop: el ? el.getBoundingClientRect().top : null, stopsClosed: stops ? stops.classList.contains('closed') : null, doneStill: still, st: ST().T1 || {} };
    }, sel);
    const fieldMove = after.elTop != null && t.elTop != null ? Math.abs(after.elTop - t.elTop) : 99;
    return { jump: Math.round(fieldMove), syJump: Math.abs(after.sy - Math.round(t.sy)), stopsClosed: after.stopsClosed, doneStill: after.doneStill, st: after.st, h: box.h };
  };

  await seed();
  const ver = await pg.evaluate(() => ({ meta: (document.querySelector('meta[name=ds-ver]') || {}).content, sw: null }));
  ok('ds-ver is 2026-12-24.71', ver.meta === '2026-12-24.71', ver);

  // Now vs Done height
  const heights = await pg.evaluate(() => {
    const g = document.querySelector('#driver .jc.open .dtp');
    const nb = g && g.querySelector('.nowbtn');
    const nowH = nb ? Math.round(nb.getBoundingClientRect().height) : 0;
    const card0 = Math.round(document.querySelector('#driver .jc.open').getBoundingClientRect().height);
    g.querySelector('input[type=time]').focus();
    const d = g.querySelector('.fdone');
    return { nowH, doneH: d ? Math.round(d.getBoundingClientRect().height) : 0, card0, card1: Math.round(document.querySelector('#driver .jc.open').getBoundingClientRect().height) };
  });
  ok('Done matches Now height', heights.nowH >= 48 && Math.abs(heights.doneH - heights.nowH) <= 2, heights);
  ok('focusing a time field does not shrink the card', Math.abs(heights.card1 - heights.card0) <= 2, heights);
  await pg.evaluate(() => { const b = document.querySelector('#driver .jc.open .dtp .fdone'); b && window.fdCommit(b); });
  await W(400);

  const fields = [
    ['odometer', '.odorin', '48213.5', s => s.odoReset === '48213.5'],
    ['pickup miles', 'input[placeholder="Pickup miles (note — not in the fare)"]', '12', s => String(s.pkm) === '12'],
    ['wait hrs', 'input[placeholder="Wait hrs (blank = none)"]', '1.5', s => String(s.wh) === '1.5'],
    ['rate override', '.brbox input', '1.45', s => String(s.br) === '1.45'],
    ['miles actual', 'input[placeholder="Miles actual (driven)"]', '22', s => String(s.mi) === '22'],
    ['actual wait', 'input[placeholder="Actual wait (hrs)"]', '0.5', s => String(s.wa) === '0.5'],
    ['revenue', 'input[placeholder="Revenue actual $"]', '80', s => String(s.ra) === '80'],
    ['trip note', 'input[placeholder="Trip note"]', 'noteA', s => s.tn === 'noteA'],
    ['halfway', 'input.hmin[data-k=half]', '41', s => String(s.hm) === '41'],
  ];

  for (const [name, sel, typed, pred] of fields) {
    await seed();
    const tapped = await tapSel('#driver .jc.open ' + sel);
    ok(name + ' field is tappable', tapped);
    if (!tapped) continue;
    await pg.evaluate((s) => { const el = document.querySelector('#driver .jc.open ' + s); if (el) { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); } }, sel);
    await pg.keyboard.type(typed, { delay: 12 });
    await W(80);
    const r = await tapDoneFor('#driver .jc.open ' + sel, 0);
    ok(name + ' Done appears', !r.noDone, r);
    ok(name + ' Done saves', !r.noDone && pred(r.st || {}), r.st);
    ok(name + ' Done does not jump', !r.noDone && r.jump <= 8, r);
    ok(name + ' Done keeps Stops open', !r.noDone && r.stopsClosed === false, r);
    ok(name + ' Done button clears', !r.noDone && r.doneStill === false, r);
  }

  // 12px wobble on odometer, miles, pickup
  for (const [name, sel, typed, pred] of [
    ['odo wobble', '.odorin', '11111', s => s.odoReset === '11111'],
    ['miles wobble', 'input[placeholder="Miles actual (driven)"]', '19', s => String(s.mi) === '19'],
  ]) {
    await seed();
    await tapSel('#driver .jc.open ' + sel);
    await pg.keyboard.type(typed, { delay: 12 });
    const r = await tapDoneFor('#driver .jc.open ' + sel, 12);
    ok(name + ' still saves', !r.noDone && pred(r.st || {}), r);
    ok(name + ' does not jump', !r.noDone && r.jump <= 8, r);
  }

  await seed();
  const locOk = await tapSel('#driver .jc.open input.loc');
  ok('pickup field is tappable', locOk);
  await pg.evaluate(() => { const i = document.querySelector('#driver .jc.open input.loc'); if (i) i.setSelectionRange(i.value.length, i.value.length); });
  await pg.keyboard.press('Backspace');
  await pg.keyboard.type('Z', { delay: 12 });
  const pk = await tapDoneFor('#driver .jc.open input.loc', 12);
  ok('pickup 12px wobble saves', !pk.noDone && /Z$/.test((pk.st && pk.st.pk) || ''), pk);
  ok('pickup wobble keeps Stops open', !pk.noDone && pk.stopsClosed === false, pk);
  ok('pickup wobble does not jump', !pk.noDone && pk.jump <= 8, pk);

  // Sibling fields each keep their own Done
  await seed();
  await tapSel('#driver .jc.open input[placeholder="Pickup miles (note — not in the fare)"]');
  await pg.evaluate(() => { const el = document.querySelector('#driver .jc.open input[placeholder="Pickup miles (note — not in the fare)"]'); el.focus(); el.value = '9'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await tapSel('#driver .jc.open input[placeholder="Wait hrs (blank = none)"]');
  await pg.evaluate(() => { const el = document.querySelector('#driver .jc.open input[placeholder="Wait hrs (blank = none)"]'); el.focus(); el.value = '2'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  const sib = await pg.evaluate(() => {
    const pkm = document.querySelector('#driver .jc.open input[placeholder="Pickup miles (note — not in the fare)"]');
    const wh = document.querySelector('#driver .jc.open input[placeholder="Wait hrs (blank = none)"]');
    const dones = [...document.querySelectorAll('.fdone')].map(b => b.dataset.fk);
    return { n: dones.length, pkm: fKey(pkm), wh: fKey(wh), hasP: dones.includes(fKey(pkm)), hasW: dones.includes(fKey(wh)), pkmFk: dones };
  });
  ok('pickup miles and wait hrs each have Done', sib.hasP && sib.hasW && sib.n >= 2, sib);
  const whDone = await tapDoneFor('#driver .jc.open input[placeholder="Wait hrs (blank = none)"]', 0);
  ok('wait hrs Done saves wait, not only pickup miles', String((whDone.st || {}).wh) === '2', whDone.st);
  ok('wait hrs Done does not also save the pickup miles draft', String((whDone.st || {}).pkm || '') !== '9', whDone.st);
  const pkmStill = await pg.evaluate(() => {
    const pkm = document.querySelector('#driver .jc.open input[placeholder="Pickup miles (note — not in the fare)"]');
    return { val: pkm && pkm.value, done: [...document.querySelectorAll('.fdone')].some(b => b.dataset.fk === fKey(pkm)), saved: (ST().T1 || {}).pkm };
  });
  ok('pickup miles draft stays after wait Done', pkmStill.val === '9' && pkmStill.done, pkmStill);
  const pkmDone = await tapDoneFor('#driver .jc.open input[placeholder="Pickup miles (note — not in the fare)"]', 0);
  ok('pickup miles Done then saves', String((pkmDone.st || {}).pkm) === '9', pkmDone.st);

  await seed();
  await tapSel('#driver .jc.open input[placeholder="Miles actual (driven)"]');
  await pg.evaluate(() => { const el = document.querySelector('#driver .jc.open input[placeholder="Miles actual (driven)"]'); el.focus(); el.value = '30'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await tapSel('#driver .jc.open input[placeholder="Actual wait (hrs)"]');
  await pg.evaluate(() => { const el = document.querySelector('#driver .jc.open input[placeholder="Actual wait (hrs)"]'); el.focus(); el.value = '1'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await tapSel('#driver .jc.open input[placeholder="Revenue actual $"]');
  await pg.evaluate(() => { const el = document.querySelector('#driver .jc.open input[placeholder="Revenue actual $"]'); el.focus(); el.value = '55'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  const act = await pg.evaluate(() => {
    const sels = ['Miles actual (driven)', 'Actual wait (hrs)', 'Revenue actual $'].map(ph => document.querySelector('#driver .jc.open input[placeholder="' + ph + '"]'));
    const keys = sels.map(fKey);
    const dones = [...document.querySelectorAll('.fdone')].map(b => b.dataset.fk);
    return { keys, has: keys.every(k => dones.includes(k)), n: dones.length };
  });
  ok('actuals miles/wait/revenue each have Done', act.has, act);
  const ra = await tapDoneFor('#driver .jc.open input[placeholder="Revenue actual $"]', 0);
  ok('revenue Done saves revenue only', String((ra.st || {}).ra) === '55' && String((ra.st || {}).mi || '') !== '30', ra.st);

  // Wait type-total hours then minutes
  await seed();
  await pg.evaluate(() => {
    const d = document.querySelector('#driver .jc.open details[data-wtx]');
    if (d && !d.open) d.querySelector('summary').click();
  });
  await W(150);
  await pg.evaluate(() => { const btn = [...document.querySelectorAll('#driver .jc.open button')].find(b => /Type total/.test(b.textContent)); btn && btn.click(); });
  await W(350);
  const tot = await pg.evaluate(() => [...document.querySelectorAll('#driver .jc.open details[data-wtx] input[type=number]')].length);
  ok('wait type-total shows hours and minutes', tot >= 2, tot);
  await pg.evaluate(() => { const ins = [...document.querySelectorAll('#driver .jc.open details[data-wtx] input[type=number]')]; ins[0].scrollIntoView({ block: 'center' }); });
  await W(80);
  await pg.evaluate(() => { const ins = [...document.querySelectorAll('#driver .jc.open details[data-wtx] input[type=number]')]; ins[0].focus(); });
  await W(150);
  await pg.keyboard.type('2', { delay: 12 });
  await pg.evaluate(() => { const ins = [...document.querySelectorAll('#driver .jc.open details[data-wtx] input[type=number]')]; ins[1].focus(); });
  await W(150);
  await pg.keyboard.type('25', { delay: 12 });
  const wtD = await pg.evaluate(() => {
    const ins = [...document.querySelectorAll('#driver .jc.open details[data-wtx] input[type=number]')];
    const dones = [...document.querySelectorAll('.fdone')].map(b => b.dataset.fk);
    return { h: fKey(ins[0]), m: fKey(ins[1]), hasH: dones.includes(fKey(ins[0])), hasM: dones.includes(fKey(ins[1])), vals: ins.map(i => i.value) };
  });
  ok('wait hours and minutes each have Done', wtD.hasH && wtD.hasM, wtD);
  await pg.evaluate(() => {
    const ins = [...document.querySelectorAll('#driver .jc.open details[data-wtx] input[type=number]')];
    const b = [...document.querySelectorAll('.fdone')].find(x => x.dataset.fk === fKey(ins[1]));
    b && window.fdCommit(b);
  });
  await W(450);
  const wtSaved = await pg.evaluate(() => wtGet('T1')[0] || {});
  ok('minutes Done saves minutes', String(wtSaved.mn) === '25', wtSaved);

  // Date/time Done
  await seed();
  await pg.evaluate(() => { const t = document.querySelector('#driver .jc.open .dtp input[type=time]'); t.scrollIntoView({ block: 'center' }); t.focus(); t.value = '11:15'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await W(200);
  const dt = await tapDoneFor('#driver .jc.open .dtp input[type=time]', 0);
  ok('time Done does not jump', !dt.noDone && dt.jump <= 8, dt);
  ok('time Done keeps Stops open', !dt.noDone && dt.stopsClosed === false, dt);

  // Paste stays beside the address; Done still commits
  await seed();
  await tapSel('#driver .jc.open input.loc');
  const paste = await pg.evaluate(() => {
    const inp = document.querySelector('#driver .jc.open input.loc');
    const row = inp.parentNode;
    return { hasPaste: !!row.querySelector('.pst'), hasDone: !!document.querySelector('.fdone'), order: [...row.children].map(x => x.className || x.tagName).join('|') };
  });
  ok('stop row still has Paste next to the address', paste.hasPaste && paste.hasDone, paste);

  // Extra charges + discounts keep the box still
  await seed();
  const x0 = await pg.evaluate(() => { const box = document.querySelector('.jc.open .xtrabox'); box.scrollIntoView({ block: 'center' }); return { top: box.getBoundingClientRect().top, sy: scrollY }; });
  await W(80);
  await pg.evaluate(() => { xtraAdd('T1'); });
  await W(150);
  await pg.evaluate(() => { $('xpa').value = '7.5'; $('xpr').value = 'Trailer'; xtraSave('T1', 1, -1); });
  await W(450);
  const x1 = await pg.evaluate(() => { const box = document.querySelector('.jc.open .xtrabox'); return { top: box.getBoundingClientRect().top, xa: trip(SJ(jobs.find(j => j.uid === 'T1')), jobs.find(j => j.uid === 'T1').start, 'T1').xa, stops: ![...document.querySelectorAll('#driver .jc.open .secw')].find(w => /^\s*Stops/.test((w.querySelector('.sech b') || {}).textContent || '')).classList.contains('closed') }; });
  ok('extra charge saves', x1.xa === 7.5, x1);
  ok('extra charge keeps the box still', Math.abs(x1.top - x0.top) <= 8, { x0, x1 });
  ok('extra charge keeps Stops open', x1.stops === true);

  const d0 = await pg.evaluate(() => { const box = document.querySelector('.jc.open .discbox'); return { top: box.getBoundingClientRect().top }; });
  await pg.evaluate(() => discAdd('T1'));
  await W(150);
  await pg.evaluate(() => { $('dpa').value = '4'; $('dpr').value = 'Promo'; discSave('T1', 1); });
  await W(450);
  const d1 = await pg.evaluate(() => { const box = document.querySelector('.jc.open .discbox'); return { top: box.getBoundingClientRect().top, disc: (ST().T1 || {}).disc }; });
  ok('discount saves', /"a":4/.test(d1.disc || ''), d1);
  ok('discount keeps the box still', Math.abs(d1.top - d0.top) <= 8, { d0, d1 });

  await pg.evaluate(() => { $('xpa') && 0; xtraEdit('T1', 0); });
  await W(150);
  await pg.evaluate(() => { if ($('xpa')) { $('xpa').value = '8'; xtraSave('T1', 1, 0); } });
  await W(400);
  ok('extra charge edit saves', await pg.evaluate(() => trip(SJ(jobs.find(j => j.uid === 'T1')), jobs.find(j => j.uid === 'T1').start, 'T1').xa === 8));
  await pg.evaluate(() => xtraDel('T1', 0));
  await W(400);
  ok('extra charge clear', await pg.evaluate(() => trip(SJ(jobs.find(j => j.uid === 'T1')), jobs.find(j => j.uid === 'T1').start, 'T1').xa === 0));

  // Background redraws keep scroll + open sections
  await seed();
  await pg.evaluate(() => { try { dsClearAnchor(); } catch (e) {} window.scrollTo(0, 360); });
  await W(200);
  const r0 = await pg.evaluate(() => { const c = document.querySelector('#driver .jc.open'); const h = c && c.querySelector('.jh'); return { sy: scrollY, top: h ? h.getBoundingClientRect().top : null, stops: ![...document.querySelectorAll('#driver .jc.open .secw')].find(w => /^\s*Stops/.test((w.querySelector('.sech b') || {}).textContent || '')).classList.contains('closed') }; });
  await pg.evaluate(() => { renderQuiet(); JR.T1 = { k: 'x', paid: 12.3, rt: 20.1 }; renderQuiet(); });
  await W(500);
  const r1 = await pg.evaluate(() => { const c = document.querySelector('#driver .jc.open'); const h = c && c.querySelector('.jh'); return { sy: scrollY, top: h ? h.getBoundingClientRect().top : null, stops: ![...document.querySelectorAll('#driver .jc.open .secw')].find(w => /^\s*Stops/.test((w.querySelector('.sech b') || {}).textContent || '')).classList.contains('closed') }; });
  ok('quiet/route redraw keeps the open card still', r0.top != null && r1.top != null && Math.abs(r1.top - r0.top) <= 8, { r0, r1 });
  ok('quiet/route redraw keeps Stops open', r1.stops === true);

  await tapSel('.odorin');
  await pg.keyboard.type('777', { delay: 12 });
  const e0 = await pg.evaluate(() => ({ sy: scrollY, val: document.querySelector('.odorin').value, done: !!document.querySelector('.fdone') }));
  await pg.evaluate(() => renderQuiet());
  await W(400);
  const e1 = await pg.evaluate(() => ({ sy: scrollY, val: document.querySelector('.odorin') && document.querySelector('.odorin').value, done: !!document.querySelector('.fdone'), active: document.activeElement && document.activeElement.className }));
  ok('redraw while editing keeps the typed odometer', e1.val === '777' && e1.done, { e0, e1 });
  ok('redraw while editing does not jump', Math.abs(e1.sy - e0.sy) <= 8, { e0, e1 });

  // Tabs smoke
  await pg.evaluate(() => show('up'));
  await W(350);
  ok('Upcoming tab renders', await pg.evaluate(() => DTAB === 'up' && document.querySelectorAll('#driver .jc').length >= 0));
  await pg.evaluate(() => show('find'));
  await W(350);
  ok('Find tab has search', await pg.evaluate(() => !!document.querySelector('#cafq')));
  await pg.evaluate(() => show('newjob'));
  await W(350);
  ok('Create job form opens', await pg.evaluate(() => !$('newjob').classList.contains('hide') && !!document.querySelector('#pks input')));
  await pg.evaluate(() => show('driver'));
  await W(250);

  ok('no page errors', errs.length === 0, errs);
  ok('no unexpected console errors', cerr.length === 0, cerr);

  console.log(bad.length ? 'JUMPDONE71 FAIL ' + bad.join(', ') : 'JUMPDONE71 PASS');
  await b.close();
  clearTimeout(killer);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.log('JUMPDONE71 ERROR', e && e.stack || e); try { _b && _b.close(); } catch (x) {} clearTimeout(killer); process.exit(1); });
