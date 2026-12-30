// node tests/browser/still72.js
// 390×844: discover in-place controls, tap each one, and fail if the touched spot moves.
// Made-up data only. Navigation and destructive controls are excluded by name.
const p = require('puppeteer-core');
const U = process.env.U || 'http://127.0.0.1:8812/index.html';
const W = ms => new Promise(r => setTimeout(r, ms));
let _b;
const killer = setTimeout(() => { console.log('STILL72 TIMEOUT'); try { _b && _b.close(); } catch (e) {} process.exit(2); }, 300000);
const LIM = 8;
const EXCL = /complete job|cancel job|delete|duplicate|upload app|download proton|navigate|find job|next job|complete day|use my location|^➤|drop-off$/i;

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
  pg.on('dialog', d => d.dismiss().catch(() => {}));
  const bad = [];
  const ok = (n, pass, info) => { console.log(n, pass ? 'ok' : 'FAIL', info != null && !pass ? JSON.stringify(info) : ''); if (!pass) bad.push(n); };

  await pg.goto(U + '?x=' + Date.now(), { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction('typeof jobs!=="undefined"&&typeof render==="function"', { timeout: 20000 });
  await W(800);

  const seed = async (uid) => {
    await pg.evaluate(u => {
      window.geo = async () => [-81.9, 40.8];
      try { if (navigator.geolocation) navigator.geolocation.getCurrentPosition = (ok) => ok({ coords: { latitude: 40.8, longitude: -81.9 } }); } catch (e) {}
      jobs.length = 0;
      try { LS.st = '{}'; LS.saved = '{}'; } catch (e) {}
      try { cancelEdit(); } catch (e) {}
      try { FED.clear(); FDR.clear(); } catch (e) {}
      document.querySelectorAll('.fdone,.iedbox,#alarmdlg,#discpop,#xtrapop,#mergedlg,#deldlg,#jumpprobe').forEach(e => e.remove());
      const t = new Date(); t.setHours(8, 0, 0, 0);
      for (let i = 0; i < 12; i++) {
        const s = new Date(+t + i * 50 * 60e3);
        const cal = i % 2 === 0;
        jobs.push({
          uid: (cal ? 'CAL' : 'APP') + (i + 1), evuid: (cal ? 'CAL' : 'APP') + (i + 1),
          cal: cal ? 'BB' : 'App', inProton: cal ? 1 : 0, appSaved: !cal,
          start: s, endT: new Date(+s + 70 * 60e3), driver: 'BB',
          client: 'Sample Rider ' + (i + 1), title: 'Sample Rider ' + (i + 1), raw: 'Sample Rider ' + (i + 1),
          from: '1 Test St, Sampletown, OH', to: '9 Demo Ave, Sampletown, OH', pax: 2, vehicle: 'Ford Van',
        });
      }
      const S = ST();
      S.CAL7 = { pk: '1 Test St, Sampletown, OH & 3 Oak St, Sampletown, OH & 5 Pine St, Sampletown, OH', dz: '2 Demo Ave, Sampletown, OH & 9 Demo Ave, Sampletown, OH' };
      S.APP8 = { pk: '1 Test St, Sampletown, OH & 4 Elm St, Sampletown, OH', dz: '8 Demo Ave, Sampletown, OH' };
      LS.st = JSON.stringify(S);
      try { if (![...drv.options].some(o => o.value == 'BB')) drv.insertAdjacentHTML('beforeend', '<option value="BB">BB</option>'); } catch (e) {}
      EXP.clear(); EXP.add(u || 'CAL7'); render();
      try { dsClearAnchor(); } catch (e) {}
      window._dsNav = 0;
      scrollTo(0, 0);
    }, uid || 'CAL7');
    await W(280);
    await pg.evaluate(() => {
      const c = document.querySelector('#driver .jc.open');
      if (!c) return;
      [...c.querySelectorAll('.secw.closed')].forEach(w => w.querySelector('.sech').click());
    });
    await W(180);
  };

  const bring = async (finder) => {
    let prev = null, cur = null;
    for (let i = 0; i < 8; i++) {
      cur = await pg.evaluate(f => {
        const el = (new Function('return (' + f + ')'))()();
        if (!el) return null;
        let r = el.getBoundingClientRect();
        try { dsClearAnchor(); } catch (e) {}
      if (r.top < 70 || r.bottom > innerHeight - 30) scrollBy(0, r.top - innerHeight / 2 + r.height / 2);
        r = el.getBoundingClientRect();
        const card = el.closest('.jc');
        const hold = (card && card.querySelector('.jh')) || el.closest('.secw,.card,section') || el.parentElement;
        return {
          x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top,
          holdTop: hold ? hold.getBoundingClientRect().top : r.top,
          label: (el.getAttribute('aria-label') || el.textContent || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 48),
        };
      }, finder);
      if (!cur) return null;
      if (prev && Math.abs(prev.top - cur.top) < 1 && Math.abs(prev.y - cur.y) < 1) return cur;
      prev = cur;
      await W(120);
    }
    return cur;
  };

  const measure = async (finder) => pg.evaluate(f => {
    const el = (new Function('return (' + f + ')'))()();
    const visible = el && el.getClientRects().length && el.getBoundingClientRect().height > 0;
    if (visible) return { top: el.getBoundingClientRect().top, used: 'self' };
    const card = document.querySelector('#driver .jc.open') || document.querySelector('#driver .jc') || document.querySelector('section:not(.hide)');
    const hold = card && (card.querySelector('.jh') || card.querySelector('.sech') || card);
    return hold ? { top: hold.getBoundingClientRect().top, used: 'anchor' } : null;
  }, finder);

  await seed('CAL7');
  const discovered = await pg.evaluate(() => {
    const root = document.querySelector('#driver .jc.open');
    if (!root) return [];
    return [...root.querySelectorAll('button, .sech, .ied, summary, input[type=checkbox]')].map((el, i) => {
      const label = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 48);
      const oc = el.getAttribute('onclick') || '';
      const stay = el.dataset.stay || '';
      return { i, label, oc, stay, tag: el.tagName };
    });
  });
  const targets = discovered.filter(d => d.label && !EXCL.test(d.label) && !/^➤/.test(d.label));
  ok('discovered in-place controls', targets.length >= 20, { discovered: discovered.length, targets: targets.length });

  const finderFor = (d) => `() => {
    const root = document.querySelector('#driver .jc.open');
    if (!root) return null;
    const els = [...root.querySelectorAll('button, .sech, .ied, summary, input[type=checkbox]')];
    if (${JSON.stringify(d.stay)}) { const hit = root.querySelector('[data-stay="' + ${JSON.stringify(d.stay)} + '"]'); if (hit) return hit; }
    if (${JSON.stringify(d.oc)}) { const hit = els.find(x => (x.getAttribute('onclick') || '') === ${JSON.stringify(d.oc)}); if (hit) return hit; }
    const same = els.filter(x => ((x.getAttribute('aria-label') || x.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 48) === ${JSON.stringify(d.label)}));
    return same[${d.i} % Math.max(same.length, 1)] || same[0] || null;
  }`;

  // Index among the same label is stabler than the raw discovery index after a reset.
  const labelIndex = {};
  for (const d of targets) {
    const n = labelIndex[d.label] || 0;
    labelIndex[d.label] = n + 1;
    await seed('CAL7');
    const finder = `() => {
      const root = document.querySelector('#driver .jc.open');
      if (!root) return null;
      if (${JSON.stringify(d.stay)}) { const hit = root.querySelector('[data-stay=${JSON.stringify(d.stay)}]'); if (hit) return hit; }
      const els = [...root.querySelectorAll('button, .sech, .ied, summary, input[type=checkbox]')];
      if (${JSON.stringify(d.oc)}) {
        const hits = els.filter(x => (x.getAttribute('onclick') || '') === ${JSON.stringify(d.oc)});
        return hits[${n}] || hits[0] || null;
      }
      const same = els.filter(x => ((x.getAttribute('aria-label') || x.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 48) === ${JSON.stringify(d.label)}));
      return same[${n}] || null;
    }`;
    const before = await bring(finder);
    if (!before) { ok('present ' + d.label, false, d); continue; }
    await W(40);
    let before2 = await bring(finder);
    if (before2 && (before2.y < 8 || before2.y > 830)) {
      await pg.evaluate(() => { try { dsClearAnchor(); } catch (e) {} });
      before2 = await bring(finder);
    }
    if (!before2 || before2.y < 8 || before2.y > 830) { ok('on screen ' + d.label, false, before2); continue; }
    const hitOk = await pg.evaluate((p, label) => {
      const el = document.elementFromPoint(p.x, p.y);
      const t = el && (el.closest('button, .sech, .ied, summary, input') || el);
      const txt = t && (t.getAttribute('aria-label') || t.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 48);
      return txt === label || (t && t.getAttribute && t.getAttribute('aria-label') === label);
    }, before2, d.label);
    if (!hitOk) {
      await W(300);
      before2 = await bring(finder);
      if (!before2) { ok('on screen ' + d.label, false); continue; }
    }
    await pg.touchscreen.tap(before2.x, before2.y);
    await W(650);
    const after = await pg.evaluate(f => {
      const el = (new Function('return (' + f + ')'))()();
      const visible = el && el.getClientRects().length && el.getBoundingClientRect().height > 0;
      if (visible) return { top: el.getBoundingClientRect().top, used: 'self' };
      return null;
    }, finder);
    if (after) ok('still ' + d.label + (n ? ' #' + n : ''), Math.abs(after.top - before2.top) <= LIM, { move: Math.abs(after.top - before2.top), before: before2.top, after });
    else {
      const hold = await pg.evaluate(() => {
        const card = document.querySelector('#driver .jc.open') || document.querySelector('#driver .jc');
        const h = card && (card.querySelector('.jh') || card);
        return h ? h.getBoundingClientRect().top : null;
      });
      ok('still ' + d.label + (n ? ' #' + n : ''), hold != null && Math.abs(hold - before2.holdTop) <= LIM, { hold, before: before2.holdTop, gone: true });
    }
    await pg.evaluate(() => {
      document.querySelectorAll('.iedbox,#alarmdlg,#discpop,#xtrapop,#mergedlg,#deldlg').forEach(e => e.remove());
      try { if (window.CARD_EDIT) cancelEdit(); } catch (e) {}
    });
  }

  // Every Done on the open card, including time/date fields, top and bottom of a long card.
  await seed('CAL7');
  const fields = await pg.evaluate(() => {
    const root = document.querySelector('#driver .jc.open');
    return [...root.querySelectorAll('input,select,textarea')]
      .filter(el => el.offsetParent && !/^(checkbox|radio|button|file|hidden)$/.test(el.type))
      .map((el, i) => ({ i, ph: el.placeholder || el.getAttribute('aria-label') || el.type, type: el.type }));
  });
  ok('card has Done fields', fields.length >= 8, fields.length);
  for (const f of fields) {
    await seed(f.i % 2 ? 'APP8' : 'CAL7');
    const finder = `() => {
      const root = document.querySelector('#driver .jc.open');
      if (!root) return null;
      const els = [...root.querySelectorAll('input,select,textarea')].filter(el => el.offsetParent && !/^(checkbox|radio|button|file|hidden)$/.test(el.type));
      return els[${f.i}] || null;
    }`;
    await pg.evaluate(fn => {
      const el = (new Function('return (' + fn + ')'))()();
      if (!el) return;
      const r = el.getBoundingClientRect();
      scrollTo(0, Math.max(0, scrollY + r.top - innerHeight / 2));
      el.focus();
      if (el.tagName === 'SELECT') return;
      if (el.type === 'date' || el.type === 'time' || el.type === 'datetime-local') return;
      el.value = el.value || '4';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, finder);
    await W(120);
    const before = await pg.evaluate(fn => {
      const el = (new Function('return (' + fn + ')'))()();
      if (!el) return null;
      const b = [...document.querySelectorAll('.fdone')].find(x => (x.dataset.fk && typeof fKey === 'function' && x.dataset.fk === fKey(el)) || (x.dataset.grp && x.closest('.dtp') && x.closest('.dtp').contains(el)));
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.left + Math.min(24, r.width / 2), y: r.top + r.height / 2, top: el.getBoundingClientRect().top };
    }, finder);
    if (!before) { console.log('no Done', f.ph); continue; }
    if (before.y < 0 || before.y > 844) {
      await pg.evaluate(fn => {
        const el = (new Function('return (' + fn + ')'))()();
        if (!el) return;
        const r = el.getBoundingClientRect();
        scrollTo(0, Math.max(0, scrollY + r.top - innerHeight / 2));
      }, finder);
      await W(40);
    }
    const before2 = await pg.evaluate(fn => {
      const el = (new Function('return (' + fn + ')'))()();
      const b = el && [...document.querySelectorAll('.fdone')].find(x => (x.dataset.fk && x.dataset.fk === fKey(el)) || (x.dataset.grp && x.closest('.dtp') && x.closest('.dtp').contains(el)));
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.left + Math.min(24, r.width / 2), y: r.top + r.height / 2, top: el.getBoundingClientRect().top };
    }, finder);
    if (!before2) { ok('Done present ' + f.ph, false); continue; }
    await pg.touchscreen.tap(before2.x, before2.y);
    await W(280);
    const mid = await measure(finder);
    await W(700);
    const late = await measure(finder);
    const move = late ? Math.abs(late.top - before2.top) : 999;
    ok('Done stays ' + f.ph, move <= LIM, { move, before: before2.top, mid, late });
  }

  // Inline edit save and cancel
  for (const action of ['iedsave', 'iedcancel']) {
    await seed('CAL7');
    const pencil = `() => document.querySelector('#driver .jc.open .ied[data-stay="CAL7:end"]')`;
    const before = await bring(pencil);
    ok('end pencil for ' + action, !!before);
    if (!before) continue;
    await pg.touchscreen.tap(before.x, before.y);
    await W(250);
    const opened = await pg.evaluate(() => !!document.querySelector('#driver .jc.open .iedbox'));
    if (!opened) await pg.evaluate(() => document.querySelector('#driver .jc.open .ied[data-stay="CAL7:end"]').click());
    await W(150);
    const btn = await bring(`() => document.querySelector('#driver .jc.open .iedbox .${action}')`);
    ok(action + ' present', !!btn);
    if (!btn) continue;
    await pg.touchscreen.tap(btn.x, btn.y);
    await W(400);
    const after = await measure(pencil);
    const move = after ? Math.abs(after.top - before.top) : 999;
    ok(action + ' stays still', move <= 16, { move, before: before.top, after });
  }

  // In-card Edit cancel and save
  await seed('CAL7');
  const editBtn = `() => [...document.querySelectorAll('#driver .jc.open button')].find(b => b.textContent.trim() === 'Edit')`;
  let before = await bring(editBtn);
  ok('card Edit present', !!before);
  if (before) {
    await pg.touchscreen.tap(before.x, before.y);
    await W(450);
    let opened = await pg.evaluate(() => !!document.querySelector('#driver .cardedit #newjob'));
    if (!opened) {
      await pg.evaluate(() => { const btn = [...document.querySelectorAll('#driver .jc.open button')].find(b => b.textContent.trim() === 'Edit'); btn && btn.click(); });
      await W(400);
      opened = await pg.evaluate(() => !!document.querySelector('#driver .cardedit #newjob'));
    }
    ok('card Edit opens in the card', opened);
    const cancel = await bring(`() => [...document.querySelectorAll('#driver .cardedit button')].find(b => /Cancel edit/.test(b.textContent || ''))`);
    if (cancel) {
      const head = await pg.evaluate(() => document.querySelector('#driver .jc.open .jh').getBoundingClientRect().top);
      const cancelHit = await pg.evaluate(p => { const el = document.elementFromPoint(p.x, p.y); return !!(el && /Cancel edit/.test(el.textContent || '')); }, cancel);
      if (!cancelHit) await W(400);
      const cancel2 = cancelHit ? cancel : await bring(`() => [...document.querySelectorAll('#driver .cardedit button')].find(b => /Cancel edit/.test(b.textContent || ''))`);
      await pg.touchscreen.tap(cancel2.x, cancel2.y);
      await W(450);
      const head2 = await pg.evaluate(() => { const h = document.querySelector('#driver .jc.open .jh') || document.querySelector('#driver .jc .jh'); return h ? h.getBoundingClientRect().top : null; });
      ok('card Edit cancel stays still', head2 != null && Math.abs(head2 - head) <= 16, { head, head2 });
    } else ok('card Edit cancel present', false);
  }

  await seed('APP8');
  before = await bring(`() => [...document.querySelectorAll('#driver .jc.open button')].find(b => b.textContent.trim() === 'Edit')`);
  if (before) {
    await pg.touchscreen.tap(before.x, before.y);
    await W(450);
    if (!(await pg.evaluate(() => !!document.querySelector('#driver .cardedit #newjob')))) {
      await pg.evaluate(() => { const btn = [...document.querySelectorAll('#driver .jc.open button')].find(b => b.textContent.trim() === 'Edit'); btn && btn.click(); });
      await W(500);
    }
    await W(700);
    const save = await bring(`() => document.querySelector('#driver .cardedit #nsave')`);
    ok('card Edit save present', !!save);
    if (save) {
      await pg.evaluate(() => { const p = document.querySelector('#driver .cardedit #pks input'); if (p && !p.value) p.value = '1 Test St, Sampletown, OH'; });
      const save2 = await bring(`() => document.querySelector('#driver .cardedit #nsave')`);
      const head = await pg.evaluate(() => document.querySelector('#driver .jc.open .jh').getBoundingClientRect().top);
      await pg.touchscreen.tap(save2.x, save2.y);
      await W(800);
      const head2 = await pg.evaluate(() => {
        const card = [...document.querySelectorAll('#driver .jc')].find(c => ((c.querySelector('.jh') || {}).getAttribute('onclick') || '') === "tog('APP8')");
        return card ? card.querySelector('.jh').getBoundingClientRect().top : null;
      });
      ok('card Edit save stays still', head2 != null && Math.abs(head2 - head) <= 24, { head, head2 });
      await pg.evaluate(() => { try { cancelEdit(); } catch (e) {} });
    }
  }

  // Remove a stop
  await seed('CAL7');
  const rm = `() => document.querySelector('#driver .jc.open button[onclick*="csEd"][onclick*=",null)"]')`;
  before = await bring(rm);
  ok('remove stop present', !!before);
  if (before) {
    await pg.touchscreen.tap(before.x, before.y);
    await W(450);
    const after = await measure(rm);
    const base = after && after.used === 'anchor' ? before.holdTop : before.top;
    const move = after ? Math.abs(after.top - base) : 999;
    ok('remove stop stays still', move <= LIM, { move, before, after });
  }

  // Wobble Done, then Android keyboard close: visual viewport changes, layout stays.
  await pg.goto(U + '?x=' + Date.now(), { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction('typeof jobs!=="undefined"&&typeof render==="function"', { timeout: 20000 });
  await W(600);
  await seed('CAL7');
  await pg.evaluate(() => {
    const el = document.querySelector('#driver .jc.open input[placeholder="Miles actual (driven)"]');
    const r = el.getBoundingClientRect();
    try { dsClearAnchor(); } catch (e) {}
    scrollBy(0, r.top - 280);
    el.focus(); el.value = '16'; el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await W(200);
  const wob = await pg.evaluate(() => {
    const el = document.querySelector('#driver .jc.open input[placeholder="Miles actual (driven)"]');
    const b = el && [...document.querySelectorAll('.fdone')].find(x => x.dataset.fk === fKey(el));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: el.getBoundingClientRect().top, hit: hit && (hit.className || hit.tagName) };
  });
  ok('wobble Done present', !!wob && wob.y > 0 && wob.y < 844, wob);
  if (wob) await pg.touchscreen.touchStart(wob.x, wob.y);
  if (wob) await pg.touchscreen.touchMove(wob.x + 3, wob.y + 14);
  if (wob) await pg.touchscreen.touchEnd();
  await W(200);
  const wobMid = await pg.evaluate(() => { const el = document.querySelector('#driver .jc.open input[placeholder="Miles actual (driven)"]'); return el ? { top: el.getBoundingClientRect().top, sy: scrollY, done: !!document.querySelector('.fdone'), mi: (ST().CAL7 || {}).mi } : null; });
  await pg.evaluate(() => {
    /* Android Chrome: layout viewport stays put; keyboard close changes visualViewport and often nudges scroll. */
    scrollBy(0, -70);
    visualViewport.dispatchEvent(new Event('resize'));
    visualViewport.dispatchEvent(new Event('scroll'));
  });
  await W(500);
  const wobAfter = await pg.evaluate(() => {
    const el = document.querySelector('#driver .jc.open input[placeholder="Miles actual (driven)"]');
    return el ? el.getBoundingClientRect().top : null;
  });
  const wobDone = await pg.evaluate(() => ({ mi: (ST().CAL7 || {}).mi, done: !!document.querySelector('.fdone') }));
  ok('wobble Done and keyboard close stay still', wob && wobAfter != null && Math.abs(wobAfter - wob.top) <= 20, { wob, before: wob && wob.top, mid: wobMid, after: wobAfter, wobDone });

  // Delayed calendar refresh after Done
  await seed('CAL7');
  await pg.evaluate(() => {
    const el = document.querySelector('#driver .jc.open input[placeholder="Wait hrs (blank = none)"]');
    const r = el.getBoundingClientRect();
    try { dsClearAnchor(); } catch (e) {}
    scrollBy(0, r.top - 280);
    el.focus(); el.value = '0.5'; el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await W(120);
  const rf = await pg.evaluate(() => {
    const el = document.querySelector('#driver .jc.open input[placeholder="Wait hrs (blank = none)"]');
    const b = [...document.querySelectorAll('.fdone')].find(x => x.dataset.fk === fKey(el));
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: el.getBoundingClientRect().top };
  });
  await pg.touchscreen.tap(rf.x, rf.y);
  await W(200);
  await pg.evaluate(() => {
    const feed = jobs.map(j => ({ ...j, start: new Date(j.start), endT: j.endT ? new Date(j.endT) : null }));
    jobs.length = 0; feed.forEach(j => jobs.push(j));
    mergeSaved(); mergeToff(); render();
  });
  await W(450);
  const rfAfter = await pg.evaluate(() => {
    const el = document.querySelector('#driver .jc.open input[placeholder="Wait hrs (blank = none)"]');
    return el ? el.getBoundingClientRect().top : null;
  });
  ok('Done stays still through calendar refresh', rfAfter != null && Math.abs(rfAfter - rf.top) <= LIM, { before: rf.top, after: rfAfter });

  // Other screens with in-place controls. Owner stays locked without the PIN, so use Upcoming and Find.
  await pg.evaluate(() => { try { show('up'); } catch (e) {} });
  await W(300);
  const up = await pg.evaluate(() => [...document.querySelectorAll('#driver button, #driver .sech, #driver summary')].filter(el => el.offsetParent).slice(0, 4).map((el, i) => ({ i, label: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40) })));
  ok('upcoming has in-place controls', up.length > 0, up);
  for (const d of up) {
    if (!d.label || EXCL.test(d.label)) continue;
    const finder = `() => [...document.querySelectorAll('#driver button, #driver .sech, #driver summary')].filter(el => el.offsetParent)[${d.i}]`;
    const b0 = await bring(finder);
    if (!b0 || b0.y < 8 || b0.y > 830) continue;
    await pg.touchscreen.tap(b0.x, b0.y);
    await W(350);
    const a0 = await measure(finder);
    const move = a0 ? Math.abs(a0.top - (a0.used === 'anchor' ? b0.holdTop : b0.top)) : 999;
    ok('upcoming still ' + d.label, move <= 16, { move, b0, a0 });
  }

  await pg.evaluate(() => {
    try { show('find'); } catch (e) { try { DTAB = 'find'; renderDriver(); } catch (_) {} }
  });
  await W(400);
  const findBtn = await bring(`() => document.querySelector('#cafnew')`);
  if (findBtn && findBtn.y > 8 && findBtn.y < 830) {
    const find2 = await bring(`() => document.querySelector('#cafnew')`);
    await pg.touchscreen.tap(find2.x, find2.y);
    await W(700);
    const findAfter = await pg.evaluate(() => { const el = document.querySelector('#cafnew'); return el && el.getClientRects().length ? el.getBoundingClientRect().top : null; });
    const findState = await pg.evaluate(() => ({ dtab: window.DTAB, exists: !!document.querySelector('#cafnew'), sy: scrollY, findHide: document.getElementById('driver').classList.contains('hide') }));
    ok('Find control stays still', findAfter != null && Math.abs(findAfter - find2.top) <= 16, { before: find2.top, after: findAfter, findState });
  } else ok('Find control present', false, findBtn);

  // Proof: a control that jumps must make this suite's measurement fail.
  await pg.evaluate(() => { try { show('driver'); } catch (e) {} });
  await seed('CAL7');
  await pg.evaluate(() => {
    window._dsNav = Date.now() + 60000;
    try { dsClearAnchor(); } catch (e) {}
    const card = document.querySelector('#driver .jc.open');
    const probe = document.createElement('button');
    probe.id = 'jumpprobe';
    probe.type = 'button';
    probe.textContent = 'Jump probe';
    probe.onclick = () => {
      const spacer = document.createElement('div');
      spacer.id = 'jumpspacer';
      spacer.style.height = '420px';
      card.parentNode.insertBefore(spacer, card);
      scrollTo(0, 0);
    };
    card.appendChild(probe);
  });
  const probe = await bring(`() => document.getElementById('jumpprobe')`);
  await pg.evaluate(() => { window._dsNav = Date.now() + 60000; try { dsClearAnchor(); } catch (e) {} });
  await pg.touchscreen.tap(probe.x, probe.y);
  await W(200);
  let jumped = await pg.evaluate(() => !!document.getElementById('jumpspacer'));
  if (!jumped) await pg.evaluate(() => document.getElementById('jumpprobe').click());
  await W(200);
  const probeAfter = await pg.evaluate(() => { const el = document.getElementById('jumpprobe'); return el ? el.getBoundingClientRect().top : null; });
  const probeMove = probeAfter != null ? Math.abs(probeAfter - probe.top) : 999;
  ok('suite catches an injected jump', probeMove > LIM, { probeMove, before: probe.top, after: probeAfter, jumped });
  await pg.evaluate(() => {
    window._dsNav = 0;
    document.getElementById('jumpprobe')?.remove();
    document.getElementById('jumpspacer')?.remove();
  });

  ok('no page errors', errs.length === 0, errs);
  console.log(bad.length ? 'STILL72 FAIL ' + bad.join(', ') : 'STILL72 PASS');
  await b.close();
  clearTimeout(killer);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
