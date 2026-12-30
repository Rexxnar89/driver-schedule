// node tests/browser/editors73.js
// Inline editors must stay inside the card, keep the time text readable, and not widen the page.
// Covers completed split-leg cards, multi-stop cards, and a 360px phone. Made-up data only.
const p = require('puppeteer-core');
const U = process.env.U || 'http://127.0.0.1:8812/index.html';
const W = ms => new Promise(r => setTimeout(r, ms));
let _b;
const killer = setTimeout(() => { console.log('EDITORS73 TIMEOUT'); try { _b && _b.close(); } catch (e) {} process.exit(2); }, 120000);

(async () => {
  const b = await p.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'], protocolTimeout: 60000 });
  _b = b;
  const pg = await (await b.createBrowserContext()).newPage();
  pg.setDefaultTimeout(20000);
  await pg.setRequestInterception(true);
  pg.on('request', r => {
    const u = r.url();
    if (/script\.google/.test(u)) return r.respond({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '{"ok":true,"items":[],"now":1,"ts":{}}' });
    if (/open-meteo|project-osrm|nominatim|photon/.test(u)) return r.respond({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '{}' });
    if (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(u) || /^data:/.test(u)) return r.continue();
    return r.respond({ status: 200, body: '' });
  });
  const bad = [];
  const ok = (n, pass, info) => { console.log(n, pass ? 'ok' : 'FAIL', info != null && !pass ? JSON.stringify(info) : ''); if (!pass) bad.push(n); };

  const open = async (width) => {
    await pg.setViewport({ width, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await pg.goto(U + '?x=' + Date.now(), { waitUntil: 'domcontentloaded' });
    await pg.waitForFunction('typeof jobs!=="undefined"&&typeof render==="function"', { timeout: 20000 });
    await W(700);
  };

  const seedSplit = async () => {
    await pg.evaluate(() => {
      jobs.length = 0;
      const t = new Date(); t.setHours(8, 45, 0, 0);
      const leg = new Date(t); leg.setHours(11, 0, 0, 0);
      jobs.push({ uid: 'SPL1', evuid: 'SPL1', cal: 'App', appSaved: 1, start: t, endT: new Date(+t + 2 * 36e5), driver: 'BB', client: 'Sample Split Rider', title: 'Sample Split Rider', raw: 'Sample Split Rider', from: '1 Test St, Sampletown, OH', to: '2 Demo Ave, Sampletown, OH', pax: 2, vehicle: 'Ford Van' });
      const S = ST();
      S.SPL1 = { st: 'Done', l1done: +t + 90 * 60e3, legs: [{ t: +leg, pk: '3 Oak St, Sampletown, OH', dz: '4 Pine St, Sampletown, OH', drv: 'BB' }] };
      LS.st = JSON.stringify(S);
      EXP.clear(); EXP.add('SPL1'); render();
    });
    await W(400);
  };

  const seedStops = async () => {
    await pg.evaluate(() => {
      jobs.length = 0;
      const t = new Date(); t.setHours(9, 0, 0, 0);
      jobs.push({ uid: 'STP1', evuid: 'STP1', cal: 'App', appSaved: 1, start: t, endT: new Date(+t + 2 * 36e5), driver: 'BB', client: 'Sample Multi Stop Rider', title: 'Sample Multi Stop Rider', raw: 'Sample Multi Stop Rider', from: '1 Test St, Sampletown, OH', to: '9 Demo Ave, Sampletown, OH', pax: 3, vehicle: 'Ford Van' });
      const S = ST();
      S.STP1 = { pk: '1 Test St, Sampletown, OH & 3 Oak St, Sampletown, OH & 5 Pine St, Sampletown, OH', dz: '2 Demo Ave, Sampletown, OH & 9 Demo Ave, Sampletown, OH' };
      LS.st = JSON.stringify(S);
      EXP.clear(); EXP.add('STP1'); render();
    });
    await W(400);
    await pg.evaluate(() => {
      const c = document.querySelector('#driver .jc.open');
      if (c) [...c.querySelectorAll('.secw.closed')].forEach(w => w.querySelector('.sech').click());
    });
    await W(200);
  };

  const checkEditor = async (name, label) => {
    const before = await pg.evaluate(lab => {
      const btn = document.querySelector('.jc.open .ied[aria-label="' + lab + '"]');
      if (!btn) return null;
      btn.scrollIntoView({ block: 'center' });
      const text = btn.closest('.iedrow, .jend, .cbadge, .secb > div') || btn.parentElement;
      return { textW: text.getBoundingClientRect().width, pageW: document.documentElement.scrollWidth, viewW: document.documentElement.clientWidth };
    }, label);
    if (!before) { ok(name + ' pencil present', false, label); return; }
    await pg.evaluate(lab => document.querySelector('.jc.open .ied[aria-label="' + lab + '"]').click(), label);
    await W(200);
    const after = await pg.evaluate(lab => {
      const btn = document.querySelector('.jc.open .ied[aria-label="' + lab + '"]');
      const box = document.querySelector('.jc.open .iedbox');
      const card = document.querySelector('.jc.open');
      const text = btn && (btn.closest('.iedrow, .jend, .cbadge, .secb > div') || btn.parentElement);
      const cr = card.getBoundingClientRect();
      const br = box && box.getBoundingClientRect();
      const save = box && box.querySelector('.iedsave');
      const cancel = box && box.querySelector('.iedcancel');
      const sr = save && save.getBoundingClientRect();
      const xr = cancel && cancel.getBoundingClientRect();
      const tr = text && text.getBoundingClientRect();
      return {
        open: !!box,
        textW: text ? text.getBoundingClientRect().width : 0,
        boxRight: br ? br.right : null,
        boxLeft: br ? br.left : null,
        boxTop: br ? br.top : null,
        textBottom: tr ? tr.bottom : null,
        cardRight: cr.right,
        cardLeft: cr.left,
        pageW: document.documentElement.scrollWidth,
        viewW: document.documentElement.clientWidth,
        time: box && box.querySelector('input[type=time]') ? box.querySelector('input[type=time]').value : '',
        label: box && box.querySelector('.iedlab') ? box.querySelector('.iedlab').textContent : '',
        sameRow: !!(sr && xr && Math.abs(sr.top - xr.top) < 4 && Math.abs(sr.bottom - xr.bottom) < 6),
      };
    }, label);
    ok(name + ' editor opens', after.open, after);
    ok(name + ' keeps the time text readable', after.textW >= Math.min(before.textW, 90) - 1, { before, after });
    ok(name + ' stays inside the card', after.boxLeft >= after.cardLeft - 1 && after.boxRight <= after.cardRight + 1, after);
    ok(name + ' does not widen the page', after.pageW <= after.viewW + 1, after);
    ok(name + ' opens under the value it edits', after.boxTop != null && after.textBottom != null && after.boxTop >= after.textBottom - 2, after);
    ok(name + ' keeps Save and Cancel on one row', after.sameRow, after);
    await pg.evaluate(() => document.querySelectorAll('.iedbox').forEach(x => x.remove()));
    return after;
  };

  for (const width of [400, 360]) {
    await open(width);
    await seedSplit();
    const header = await pg.evaluate(() => {
      const c = document.querySelector('.jc.open');
      return { text: c ? c.querySelector('.jdate').innerText : '', end: c ? c.querySelector('.jend').innerText : '', pens: c ? [...c.querySelectorAll('.ied')].map(b => b.getAttribute('aria-label')) : [] };
    });
    ok(width + ' split card shows leg and start', /Leg 2/.test(header.text) && /8:45/.test(header.text), header);
    ok(width + ' end line has a space before est', /[AP]M\s+est\./.test(header.end.replace(/\s+/g, ' ')), header.end);

    const overlaps = await pg.evaluate(() => {
      const hits = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
      const textRects = (root, skip) => {
        const out = [];
        const walk = node => {
          if (node.nodeType === 1 && (node === skip || node.classList.contains('ied') || node.classList.contains('iedbox'))) return;
          if (node.nodeType === 3 && node.textContent.trim()) {
            const range = document.createRange();
            range.selectNodeContents(node);
            out.push(...range.getClientRects());
          } else node.childNodes.forEach(walk);
        };
        walk(root);
        return out;
      };
      return [...document.querySelectorAll('.jc.open .ied')].map(btn => {
        const host = btn.closest('.iedrow, .jend, .cbadge, .iedval, .secb > div') || btn.parentElement;
        const icon = btn.getBoundingClientRect();
        const bad = textRects(host, btn).filter(r => hits(icon, r)).map(r => ({ l: r.left, r: r.right, t: r.top, b: r.bottom }));
        return { label: btn.getAttribute('aria-label'), overlap: bad.length > 0, bad, icon: { l: icon.left, r: icon.right } };
      });
    });
    ok(width + ' visible pencils do not overlap their text', overlaps.length > 0 && overlaps.every(x => !x.overlap), overlaps.filter(x => x.overlap));
    const beside = await pg.evaluate(() => {
      const textRect = btn => {
        const host = btn.closest('.iedrow, .jend, .cbadge') || btn.parentElement;
        const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
        let node, last = null;
        while ((node = walker.nextNode())) {
          if (node.parentElement && node.parentElement.closest('.ied, .iedbox')) continue;
          if (!(node.textContent || '').trim()) continue;
          if (btn.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const rects = [...range.getClientRects()].filter(r => r.width);
          if (rects.length) last = rects[rects.length - 1];
        }
        return last;
      };
      return ['Edit leg 2 pickup time', 'Edit start time', 'Edit end time'].map(label => {
        const btn = document.querySelector('.jc.open .ied[aria-label="' + label + '"]');
        const text = btn && textRect(btn);
        const icon = btn && btn.getBoundingClientRect();
        const gap = text && icon ? icon.left - text.right : null;
        const same = !!(text && icon && Math.abs((icon.top + icon.height / 2) - (text.top + text.height / 2)) < 14 && gap >= -1 && gap <= 14);
        return { label, same, gap };
      });
    });
    ok(width + ' header pencils stay beside their time', beside.every(x => x.same), beside);
    const wrapped = await pg.evaluate(() => {
      const header = document.querySelector('.jc.open .jdate');
      const prev = header.style.fontFamily;
      header.style.fontFamily = '"DejaVu Sans", sans-serif';
      const rows = ['Edit leg 2 pickup time', 'Edit start time', 'Edit end time'].map(label => {
        const btn = document.querySelector('.jc.open .ied[aria-label="' + label + '"]');
        const host = btn.closest('.iedrow, .jend, .cbadge') || btn.parentElement;
        const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
        let node, last = null, lines = 0;
        while ((node = walker.nextNode())) {
          if (node.parentElement && node.parentElement.closest('.ied, .iedbox')) continue;
          if (!(node.textContent || '').trim()) continue;
          if (btn.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const rects = [...range.getClientRects()].filter(r => r.width);
          lines += rects.length;
          if (rects.length) last = rects[rects.length - 1];
        }
        const icon = btn.getBoundingClientRect();
        const gap = last ? icon.left - last.right : null;
        const same = !!(last && Math.abs((icon.top + icon.height / 2) - (last.top + last.height / 2)) < 14 && gap >= -1 && gap <= 14);
        return { label, same, gap, lines };
      });
      header.style.fontFamily = prev;
      return rows;
    });
    ok(width + ' wrapped header pencils stay after the end of the time', wrapped.every(x => x.same), wrapped);

    const contrast = await pg.evaluate(() => {
      const rgb = c => {
        const s = String(c).trim();
        if (s[0] === '#') {
          const h = s.slice(1);
          return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
        }
        const m = s.match(/[\d.]+/g);
        return m ? m.slice(0, 3).map(Number) : [0, 0, 0];
      };
      const lum = c => {
        const f = v => { v = v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        const [r, g, b] = rgb(c);
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); const hi = Math.max(x, y), lo = Math.min(x, y); return (hi + 0.05) / (lo + 0.05); };
      const header = document.querySelector('.jc.open .jdate');
      const pens = [...document.querySelectorAll('.jc.open .jdate .ied, .jc.open .jend .ied')];
      const colors = ['#7a9414', '#7cb342', '#a0401c', '#e65100', '#1565c0', '#546e7a', '#1f3a5f'];
      const saved = header.getAttribute('style') || '';
      const rows = [];
      for (const bg of colors) {
        header.style.background = bg;
        header.style.color = '#fff';
        for (const btn of pens) {
          const cs = getComputedStyle(btn);
          const icon = ratio(cs.color, cs.backgroundColor);
          const chip = Math.max(ratio(cs.backgroundColor, bg), ratio(cs.borderTopColor, bg));
          rows.push({ bg, label: btn.getAttribute('aria-label'), icon, chip, color: cs.color, fill: cs.backgroundColor, border: cs.borderTopColor });
        }
      }
      header.setAttribute('style', saved);
      return rows;
    });
    ok(width + ' header pencils contrast on completed and driver colors', contrast.length > 0 && contrast.every(x => x.icon >= 4.5 && x.chip >= 3), contrast.filter(x => x.icon < 4.5 || x.chip < 3));

    const start = await checkEditor(width + ' start', 'Edit start time');
    ok(width + ' start editor edits the shown start', start && start.time === '08:45', start);
    const leg = await checkEditor(width + ' leg start', 'Edit leg 2 pickup time');
    ok(width + ' leg editor edits the shown leg time', leg && leg.time === '11:00', leg);
    const endEd = await checkEditor(width + ' end', 'Edit end time');
    const shownEnd = await pg.evaluate(() => (document.querySelector('.jc.open .jend') || {}).innerText || '');
    ok(width + ' end editor edits the shown end', endEd && /1:00/.test(shownEnd) && endEd.time === '13:00', { endEd, shownEnd });
    await checkEditor(width + ' organizer', 'Edit organizer');

    await seedStops();
    await checkEditor(width + ' multi-stop start', 'Edit start time');
    await checkEditor(width + ' multi-stop end', 'Edit end time');
    await checkEditor(width + ' multi-stop organizer', 'Edit organizer');
  }

  console.log(bad.length ? 'EDITORS73 FAIL ' + bad.join(', ') : 'EDITORS73 PASS');
  await b.close();
  clearTimeout(killer);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
