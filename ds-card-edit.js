/* v72: inline card edits + default view stability.
   Loaded as text/x-ds from index.html so it runs after the mirror boot.
   Keep this file in sync with the no-jump rule in AGENTS.md. */
(function(){
const $ = id => document.getElementById(id);
const Q = u => String(u||'').replace(/\\/g,'\\\\').replace(/'/g,"\\'");
const E = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2,'0');
const ymdL = t => { const d = new Date(t); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); };
const hhmm = d => pad(d.getHours())+':'+pad(d.getMinutes());
const dtStr = d => d && !isNaN(d) ? ymdL(d)+'T'+hhmm(d) : '';
const uidOf = card => {
  const h = card && card.querySelector('.jh');
  const m = h && (h.getAttribute('onclick')||'').match(/tog\('([^']+)'\)/);
  return m && m[1];
};
const jobOf = u => (typeof jobs!=='undefined' ? jobs : []).find(j => j.uid===u || String(j.uid).replace(/'/g,"\\'")===u);
const canEdit = j => j && !j.block && j.cal!=='SAMPLE' && !window.CAL_POP;

/* ---------- persist helpers (same save/sync path as the rest of the card) ---------- */
function keep(fn){ return (window.dsStay||window.dsKeepView|| (f=>f()))(fn); }
function saveJobFields(u, patch){
  const j = jobOf(u); if(!j || !canEdit(j)) return;
  keep(()=>{
    if(patch.start){ const d = new Date(patch.start); if(!isNaN(d)) j.start = d; }
    if(patch.endT){ const d = new Date(patch.endT); if(!isNaN(d)) j.endT = d; }
    ['driver','vehicle','client','pax','ret'].forEach(k=>{ if(k in patch) j[k]=patch[k]; });
    if(patch.pax!=null) j.pax = patch.pax===''?'':+patch.pax||patch.pax;
    try{
      const S = ST(); S[u] = {...(S[u]||{})};
      if(patch.start) S[u].start = +j.start;
      if(patch.tt) S[u].tt = patch.tt;
      if(patch.pe!=null) S[u].pe = patch.pe;
      LS.st = JSON.stringify(S);
    }catch(e){}
    try{ saveCard(u); }catch(e){ try{ renderQuiet(); }catch(_){} }
  });
}
function setEnd(u, iso){
  const j = jobOf(u); if(!j || !iso) return;
  let d = new Date(iso); if(isNaN(d)) return;
  if(j.start && d < j.start) d = new Date(+d + 864e5); /* crossed midnight */
  keep(()=>{
    try{ setSt(u,'pe', dtStr(d)); }catch(e){}
    j.endT = d;
    try{ saveCard(u); }catch(e){}
  });
}
function legOnCard(card){
  const badge = card && card.querySelector('.jdate > .cbadge');
  const m = badge && String(badge.textContent || '').match(/Leg\s+(\d+)/);
  return m ? +m[1] : 0;
}
function shownEnd(card, j, P){
  const n = legOnCard(card);
  if(n > 1 && j && j.start && P && P.pe){
    const legs = (()=>{ try{ const s=SJ(j); return Array.isArray(s.legs)?s.legs:[]; }catch(_){ return []; } })();
    const leg = legs[n-2];
    if(leg && leg.t) return new Date(+new Date(leg.t) + (P.pe - j.start));
  }
  return (P && P.pe) || (j && j.endT);
}
function saveShownEnd(card, u, iso){
  const j = jobOf(u); if(!j || !iso) return;
  const n = legOnCard(card);
  const shown = new Date(iso);
  if(n > 1 && j.start && !isNaN(shown)){
    const legs = (()=>{ try{ const s=SJ(j); return Array.isArray(s.legs)?s.legs:[]; }catch(_){ return []; } })();
    const leg = legs[n-2];
    if(leg && leg.t){
      const pe = new Date(+j.start + (shown - new Date(leg.t)));
      setEnd(u, dtStr(pe));
      return;
    }
  }
  setEnd(u, iso);
}
function setStart(u, iso){
  const j = jobOf(u); if(!j || !iso) return;
  const d = new Date(iso); if(isNaN(d)) return;
  const old = j.start ? +j.start : 0;
  saveJobFields(u, {start: d});
  try{
    const s = SJ(j);
    if(s.pe && old){
      const pe = new Date(s.pe); if(!isNaN(pe)){
        const shifted = new Date(+pe + (+d - old));
        setSt(u,'pe', dtStr(shifted));
      }
    }
  }catch(e){}
}

/* ---------- default stay: the touched spot stays on screen ---------- */
(()=>{
  let A=null, own=0, finger=0, navUntil=0, ty=null, sy0=0;
  const shown = el => !!(el && el.isConnected && el.getClientRects && el.getClientRects().length && el.getBoundingClientRect().height > 0);
  const keyOf = el => {
    if(!el) return null;
    const card = el.closest && el.closest('.jc');
    const k = { card: card ? uidOf(card) : '' };
    if(el.id) k.id = el.id;
    if(el.dataset && el.dataset.stay) k.stay = el.dataset.stay;
    const oc = el.getAttribute && el.getAttribute('onclick');
    if(oc) k.oc = oc;
    if(el.classList && el.classList.contains('fdone') && el.dataset.fk) k.fk = el.dataset.fk;
    if(card && typeof fKey==='function' && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) k.fk = fKey(el);
    return k;
  };
  const find = k => {
    if(!k) return null;
    if(k.id){ const n=$(k.id); if(shown(n)) return n; }
    if(k.stay){ const n=document.querySelector('[data-stay="'+String(k.stay).replace(/"/g,'')+'"]'); if(shown(n)) return n; }
    if(k.fk){
      const cards = k.card ? [...document.querySelectorAll('.jc')].filter(c=>uidOf(c)===k.card) : [...document.querySelectorAll('.jc')];
      for(const c of cards){
        const hit=[...c.querySelectorAll('input,select,textarea')].find(x=>typeof fKey==='function'&&fKey(x)===k.fk);
        if(shown(hit)) return hit;
      }
    }
    if(k.oc){
      const root = k.card ? [...document.querySelectorAll('.jc')].find(c=>uidOf(c)===k.card) : document;
      const hit = root && [...root.querySelectorAll('[onclick]')].find(x=>x.getAttribute('onclick')===k.oc);
      if(shown(hit)) return hit;
    }
    return null;
  };
  const holdOf = el => {
    if(!el || !el.closest) return null;
    const card = el.closest('.jc');
    if(card){ const h = card.querySelector('.jh'); if(shown(h)) return h; if(shown(card)) return card; }
    return el.closest('.secw, section, .card, main') || null;
  };
  const live = () => {
    if(!A) return null;
    if(Date.now() - A.t > 8000){ A=null; return null; }
    if(shown(A.el)) return A.el;
    const n = find(A.k);
    if(shown(n)){ A.el = n; A.top = A.elTop; return n; }
    /* Control disappeared: keep the nearby card header / section still. */
    if(shown(A.hold)){ A.usingHold = 1; return A.hold; }
    const h = holdOf(A.el);
    if(shown(h)){ A.hold = h; A.holdTop = h.getBoundingClientRect().top; A.usingHold = 1; return h; }
    return null;
  };
  let fixing = 0, hops = 0;
  const fix = () => {
    if(own || fixing || !A) return;
    if(Date.now() < (window._dsNav||0) || Date.now() < navUntil) return;
    if(finger && Date.now()-finger < 900) return;
    const el = live(); if(!el) return;
    const want = A.usingHold ? A.holdTop : A.top;
    const top = el.getBoundingClientRect().top;
    const d = top - want;
    if(Math.abs(d) > 1){
      if(++hops > 16) return;
      fixing = 1; own = 1;
      try{ (window.dsOwnScroll || (f=>f()))(()=>scrollBy(0, d)); }
      finally { own = 0; fixing = 0; }
      if(shown(el)){
        const t2 = el.getBoundingClientRect().top;
        if(A.usingHold) A.holdTop = t2; else A.top = t2;
      }
      A.sy = scrollY;
    } else hops = 0;
  };
  const arm = el => {
    if(!el || !el.getBoundingClientRect) return;
    hops = 0;
    const hold = holdOf(el);
    A = { el, k:keyOf(el), top:el.getBoundingClientRect().top, elTop:el.getBoundingClientRect().top, hold, holdTop: hold ? hold.getBoundingClientRect().top : 0, usingHold:0, sy:scrollY, t:Date.now() };
  };
  const pick = t => {
    if(!t || !t.closest) return t;
    if(t.closest('.fdone')){
      const b = t.closest('.fdone');
      if(b.dataset.fk){
        const card = b.closest('.jc');
        const inp = card && [...card.querySelectorAll('input,select,textarea')].find(x=>typeof fKey==='function'&&fKey(x)===b.dataset.fk);
        if(inp) return inp;
      }
      const g = b.closest('.dtp'); const inp = g && (g.querySelector('input:focus')||g.querySelector('input'));
      if(inp) return inp;
    }
    if(t.closest('.iedbox')){
      const box = t.closest('.iedbox');
      const pen = box.previousElementSibling && box.previousElementSibling.classList && box.previousElementSibling.classList.contains('ied') ? box.previousElementSibling : box.parentElement && box.parentElement.querySelector('.ied');
      if(pen) return pen;
    }
    return t.closest('button,a,summary,label,input,select,textarea,.sech,.jh,.ied,.chip,[onclick]') || t;
  };
  document.addEventListener('pointerdown', e => { if(e.isPrimary===false) return; sy0 = scrollY; arm(pick(e.target)); }, {capture:true, passive:true});
  document.addEventListener('touchstart', e => { const t=e.touches&&e.touches[0]; if(!t) return; ty = t.clientY; sy0 = scrollY; const el=document.elementFromPoint(t.clientX,t.clientY); arm(pick(el)); }, {capture:true, passive:true});
  addEventListener('touchmove', e => {
    const y=e.touches&&e.touches[0]?e.touches[0].clientY:null;
    if(ty!=null && y!=null && Math.abs(y-ty)>24 && Math.abs(scrollY-sy0)>8){ finger=Date.now(); A=null; }
  }, {passive:true, capture:true});
  addEventListener('wheel', () => { finger=Date.now(); A=null; }, {passive:true, capture:true});
  addEventListener('scroll', () => { if(own) return; if(finger && Date.now()-finger<900) A=null; }, {passive:true});
  const later = () => { fix(); requestAnimationFrame(fix); setTimeout(fix, 80); setTimeout(fix, 240); setTimeout(fix, 700); };
  /* Immediate card rebuilds stay with tapAnchor / formstill. dsStay corrects whatever is left
     after the tap, including delayed sync and keyboard close, without fighting those keepers. */
  document.addEventListener('pointerup', () => { if(A) later(); }, true);
  document.addEventListener('click', () => { if(A) later(); }, true);
  if(window.visualViewport){
    const onVV = () => { if(!A) return; requestAnimationFrame(()=>{ fix(); setTimeout(fix, 80); setTimeout(fix, 220); }); };
    visualViewport.addEventListener('resize', onVV);
    visualViewport.addEventListener('scroll', onVV);
  }
  window.dsStay = fn => { const r = typeof fn==='function' ? fn() : fn; later(); return r; };
  window.dsStayArm = arm;
  const markNav = () => { navUntil = Date.now()+2500; A=null; };
  ['flashCard','openNext','dtGoTo','caScroll','calJump'].forEach(n => {
    const o = window[n]; if(typeof o!=='function' || o._nav) return;
    const g = function(){ markNav(); return o.apply(this, arguments); };
    g._nav=1; window[n]=g; try{ eval(n+'=g'); }catch(e){}
  });
})();

/* ---------- in-place field editors ---------- */
function closeEditors(card){ (card||document).querySelectorAll('.iedbox').forEach(x=>x.remove()); }
function editorHost(anchor){
  const box = document.createElement('div');
  box.className = 'iedbox';
  box.addEventListener('click', e => e.stopPropagation());
  box.addEventListener('pointerdown', e => e.stopPropagation());
  const top = anchor.getBoundingClientRect().top;
  /* Keep the editor out of nowrap header rows. Inside those rows it squeezed the time text
     to one character or pushed Save/Cancel off the card and widened the page. */
  const host = anchor.closest('.jdate > .iedrow') || anchor.closest('.jdate > .cbadge') || anchor.closest('.jend') || anchor.closest('.iedrow') || anchor.closest('.secb > div') || anchor.parentElement || anchor;
  host.insertAdjacentElement('afterend', box);
  /* .jdate is a flex row. .jend and the completed badge use order, so an editor with the
     default order lands above the line it edits. Keep the editor in that line's order. */
  box.style.order = getComputedStyle(host).order;
  const d = anchor.getBoundingClientRect().top - top;
  if(Math.abs(d)>1) (window.dsOwnScroll|| (f=>f()))(()=>scrollBy(0,d));
  try{ window.dsStayArm && dsStayArm(anchor); }catch(_){}
  return box;
}
function timeEditor(box, value, onSave){
  const d = value ? new Date(value) : new Date();
  const ok = d && !isNaN(d);
  const host = box.previousElementSibling;
  const pen = host && (host.classList.contains('ied') ? host : host.querySelector('.ied'));
  const lab = (pen && pen.getAttribute('aria-label')) || 'Edit time';
  box.innerHTML = `<div class="iedlab">${E(lab)}</div><input type="date" value="${ok?ymdL(d):''}"><input type="time" value="${ok?hhmm(d):''}"><div class="iedacts"><button type="button" class="btn ok iedsave">Save</button><button type="button" class="btn iedcancel">Cancel</button></div>`;
  box.querySelector('.iedcancel').onclick = () => { box.remove(); try{ window.dsStay && dsStay(); }catch(_){} };
  box.querySelector('.iedsave').onclick = () => {
    const dv = box.querySelector('input[type=date]').value, tv = box.querySelector('input[type=time]').value;
    if(!dv || !tv){ box.querySelector('input[type=time]').style.outline='2px solid #c62828'; return; }
    onSave(dv+'T'+tv); box.remove(); try{ window.dsStay && dsStay(); }catch(_){}
  };
}
function textEditor(box, value, onSave, type){
  box.innerHTML = `<input type="${type||'text'}" value="${E(value??'')}"><div class="iedacts"><button type="button" class="btn ok iedsave">Save</button><button type="button" class="btn iedcancel">Cancel</button></div>`;
  const inp = box.querySelector('input');
  box.querySelector('.iedcancel').onclick = () => { box.remove(); try{ window.dsStay && dsStay(); }catch(_){} };
  box.querySelector('.iedsave').onclick = () => { onSave(inp.value); box.remove(); try{ window.dsStay && dsStay(); }catch(_){} };
  setTimeout(()=>{ try{ inp.focus({preventScroll:true}); }catch(e){} }, 30);
}
function selectEditor(box, value, options, onSave){
  box.innerHTML = `<select>${options.map(o=>`<option value="${E(o.v)}"${String(o.v)===String(value)?' selected':''}>${E(o.t)}</option>`).join('')}</select><div class="iedacts"><button type="button" class="btn ok iedsave">Save</button><button type="button" class="btn iedcancel">Cancel</button></div>`;
  box.querySelector('.iedcancel').onclick = () => { box.remove(); try{ window.dsStay && dsStay(); }catch(_){} };
  box.querySelector('.iedsave').onclick = () => { onSave(box.querySelector('select').value); box.remove(); try{ window.dsStay && dsStay(); }catch(_){} };
}
function keepPencilWithTime(span, btn){
  /* A wrapping date leaves the pencil beside the whole block, far from the last line.
     Keep the final word and the pencil together so the pencil follows the end of the time. */
  const text = String(span.textContent || '').replace(/\s+/g, ' ').trim();
  const m = text.match(/^(.*\S)\s+(\S+)$/);
  span.textContent = '';
  if(m){
    span.appendChild(document.createTextNode(m[1] + ' '));
    const tail = document.createElement('span');
    tail.className = 'iedtail';
    tail.appendChild(document.createTextNode(m[2]));
    tail.appendChild(btn);
    span.appendChild(tail);
  }else span.appendChild(btn);
}
function pencil(stay, title){
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'ied'; b.dataset.stay = stay; b.title = title; b.setAttribute('aria-label', title);
  b.textContent = '✎';
  b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); });
  b.addEventListener('pointerdown', e => { e.stopPropagation(); try{ window.dsStayArm && dsStayArm(b); }catch(_){} });
  return b;
}
function drvOpts(){
  try{ return (typeof allDrv==='function'?allDrv():['BB','Jeffrey','Jared','Kaci']).map(n=>({v:n,t:n})); }catch(e){ return []; }
}
function vehOpts(){
  try{
    const L = (typeof VDB==='function' ? (VDB().list||[]) : []).map(v=>v.name).filter(Boolean);
    return (L.length?L:['Ford Van']).map(n=>({v:n,t:n}));
  }catch(e){ return [{v:'Ford Van',t:'Ford Van'}]; }
}

function decorateCard(card){
  if(!card || !card.classList.contains('open') || card.classList.contains('cardediting')) return;
  const u = uidOf(card); const j = jobOf(u); if(!j || !canEdit(j)) return;
  const s = (()=>{ try{ return SJ(j); }catch(e){ return {}; } })();
  const P = (()=>{ try{ return projTimes(j,s); }catch(e){ return {ps:j.start, pe:j.endT}; } })();

  const legLine = card.querySelector('.jdate > .cbadge');
  const legMatch = legLine && String(legLine.textContent || '').match(/Leg\s+(\d+)/);
  if(legLine && legMatch && !legLine.dataset.ied){
    legLine.dataset.ied = '1';
    const legN = +legMatch[1];
    const b = pencil(u+':legstart:'+legN, 'Edit leg ' + legN + ' pickup time');
    b.onclick = e => {
      e.preventDefault(); e.stopPropagation();
      closeEditors(card);
      const box = editorHost(b);
      const legs = (()=>{ try{ const st=SJ(j); return Array.isArray(st.legs)?st.legs:[]; }catch(_){ return []; } })();
      const cur = legN <= 1 ? j.start : (legs[legN-2] && legs[legN-2].t);
      timeEditor(box, cur || j.start, v => {
        if(legN <= 1) setStart(u, v);
        else { try{ legSet(u, legN-2, 't', v); }catch(_){ setStart(u, v); } }
      });
    };
    /* Keep the leg time and its pencil in one nowrap row. A bare text node lets the pencil
       wrap onto the next line when the header is narrow, and the start span's inline
       flex:1 1 auto otherwise stretches and parks that pencil on the far right. */
    const legBadge = [...legLine.querySelectorAll('span')].find(s => /Leg\s+\d+/.test(s.textContent || ''));
    const row = document.createElement('span');
    row.className = 'iedrow';
    const txt = document.createElement('span');
    while(legLine.firstChild && legLine.firstChild !== legBadge) txt.appendChild(legLine.firstChild);
    row.appendChild(txt);
    keepPencilWithTime(txt, b);
    legLine.insertBefore(row, legBadge || null);
  }
  const startSpan = card.querySelector('.jdate > span:not(.cbadge):not(.iedrow)');
  if(startSpan && !startSpan.dataset.ied){
    startSpan.dataset.ied = '1';
    const b = pencil(u+':start', 'Edit start time');
    b.onclick = e => {
      e.preventDefault(); e.stopPropagation();
      closeEditors(card);
      const box = editorHost(b);
      timeEditor(box, j.start, v => setStart(u, v));
    };
    const row = document.createElement('div');
    row.className = 'iedrow';
    startSpan.style.flex = '0 1 auto';
    startSpan.before(row);
    row.appendChild(startSpan);
    keepPencilWithTime(startSpan, b);
  }
  const endEl = card.querySelector('.jend');
  if(endEl && !endEl.dataset.ied){
    endEl.dataset.ied = '1';
    const b = pencil(u+':end', 'Edit end time');
    b.onclick = e => {
      e.preventDefault(); e.stopPropagation();
      closeEditors(card);
      const box = editorHost(b);
      timeEditor(box, shownEnd(card, j, P), v => saveShownEnd(card, u, v));
    };
    endEl.appendChild(b);
  }

  card.querySelectorAll('a[onclick*="editJob"]').forEach(a => {
    if(a.dataset.ied) return;
    a.dataset.ied = '1';
    const block = a.closest('div');
    const head = block && (block.previousElementSibling || block.parentNode);
    const label = ((block && block.textContent) || '') + ' ' + ((head && head.textContent) || '');
    const isEnd = /\bEnd\b/.test(label) && !/\bStart\b/.test((block && block.textContent) || '');
    a.textContent = '✎';
    a.setAttribute('aria-label', isEnd ? 'Edit end time' : 'Edit start time');
    a.onclick = e => {
      e.preventDefault(); e.stopPropagation();
      closeEditors(card);
      const box = editorHost(a);
      if(isEnd) timeEditor(box, P.pe || j.endT, v => setEnd(u, v));
      else timeEditor(box, j.start, v => setStart(u, v));
      return false;
    };
  });
  /* Times section: Start / End projected values still used editJob. Catch leftover Edit links by nearby label. */
  card.querySelectorAll('a').forEach(a => {
    if((a.getAttribute('onclick')||'').includes('editJob') || a.dataset.ied) return;
  });

  const details = [...card.querySelectorAll('.secw')].find(w => /^\s*Details/.test((w.querySelector('.sech b')||{}).textContent||''));
  if(details){
    details.querySelectorAll('.secb > div').forEach(row => {
      if(row.dataset.ied) return;
      const lab = (row.querySelector('span')||{}).textContent || '';
      const val = row.querySelector('span:nth-child(2)');
      if(!val) return;
      const map = {
        'Driver': () => { const b=pencil(u+':driver','Edit driver'); b.onclick=e=>{e.stopPropagation();closeEditors(card);selectEditor(editorHost(b), j.driver, drvOpts(), v=>saveJobFields(u,{driver:v}));}; return b; },
        'Vehicle': () => { const b=pencil(u+':veh','Edit vehicle'); b.onclick=e=>{e.stopPropagation();closeEditors(card);selectEditor(editorHost(b), j.vehicle||'', vehOpts(), v=>saveJobFields(u,{vehicle:v}));}; return b; },
        'Passengers': () => { const b=pencil(u+':pax','Edit passengers'); b.onclick=e=>{e.stopPropagation();closeEditors(card);textEditor(editorHost(b), j.pax||'', v=>saveJobFields(u,{pax:v}), 'number');}; return b; },
        'Organizer': () => { const b=pencil(u+':org','Edit organizer'); b.onclick=e=>{e.stopPropagation();closeEditors(card);textEditor(editorHost(b), j.client||'', v=>saveJobFields(u,{client:v}));}; return b; },
        'Trip type': () => { const b=pencil(u+':tt','Edit trip type'); b.onclick=e=>{e.stopPropagation();closeEditors(card);selectEditor(editorHost(b), (s.tt||j.tt||'rt'), [{v:'rt',t:'Round trip'},{v:'split',t:'Split'},{v:'ow',t:'One way'}], v=>{ try{ setSt(u,'tt',v); }catch(_){ } saveJobFields(u,{}); });}; return b; },
        'Trailer / Equip.': () => { const b=pencil(u+':eq','Edit trailer / equipment'); b.onclick=e=>{e.stopPropagation(); editJob(u);}; return b; }
      };
      if(map[lab]){ row.dataset.ied='1'; val.classList.add('iedval'); val.appendChild(map[lab]()); }
    });
  }

  /* Return / leave-by lines in the open card body */
  card.querySelectorAll('div').forEach(div => {
    if(div.dataset.iedr) return;
    const t = div.textContent || '';
    if(/Return pickup /.test(t) && /Type:/.test(t)){
      div.dataset.iedr = '1';
      const b = pencil(u+':rpt', 'Edit return pickup time');
      b.onclick = e => {
        e.stopPropagation(); closeEditors(card);
        const box = editorHost(b);
        const cur = s.rpt || s.retT || j.ret;
        timeEditor(box, cur, v => { try{ setSt(u,'rpt', v); if(s.retT) setSt(u,'retT', +new Date(v)); }catch(_){ } saveJobFields(u,{ret: hhmm(new Date(v))}); });
      };
      div.appendChild(b);
    }
  });

  /* Leg pickup times already have inputs; add a pencil beside any remaining plain leg time text */
  card.querySelectorAll('.legchip, #legsurf').forEach(el => {
    if(el.dataset.ied) return;
    el.dataset.ied = '1';
  });
  card.querySelectorAll('.legs label').forEach(lab => {
    if(!/Pickup time/.test(lab.textContent||'') || lab.dataset.ied) return;
    lab.dataset.ied = '1';
    const inp = lab.querySelector('input');
    if(!inp) return;
    const b = pencil(u+':legt:'+[...card.querySelectorAll('.legs label')].indexOf(lab), 'Edit leg pickup time');
    b.onclick = e => { e.stopPropagation(); try{ inp.focus({preventScroll:true}); }catch(_){ inp.focus(); } };
    lab.appendChild(b);
  });
}

function decorateAll(){
  if(mute) return;
  mute = 1;
  try{ document.querySelectorAll('#driver .jc.open, #legsurf .jc.open, #calmod .jc.open').forEach(decorateCard); }
  finally { mute = 0; }
}

/* ---------- whole-card Edit: reuse the existing Create/Edit form ---------- */
const NJ = $('newjob');
const NJ_HOME = NJ && NJ.parentNode;
const NJ_NEXT = NJ && NJ.nextSibling;
let mute = 0;
function parkForm(){
  if(!NJ || !NJ_HOME) return;
  if(NJ.parentNode !== NJ_HOME) NJ_HOME.insertBefore(NJ, NJ_NEXT);
}
function cardByUid(u){
  return [...document.querySelectorAll('#driver .jc, #calmod .jc')].find(c => uidOf(c)===u);
}
function remountCardEdit(){
  const u = window.CARD_EDIT; if(!u || !NJ) return;
  const card = cardByUid(u);
  if(!card){ parkForm(); return; }
  const slot0 = card.querySelector('.cardedit');
  if(card.classList.contains('cardediting') && slot0 && NJ.parentNode===slot0 && !NJ.classList.contains('hide')) return;
  mute = 1;
  try{
    if(!card.classList.contains('open')) card.classList.add('open');
    if(!card.classList.contains('cardediting')) card.classList.add('cardediting');
    let slot = card.querySelector('.cardedit');
    if(!slot){ slot = document.createElement('div'); slot.className='cardedit'; const hd=card.querySelector('.jh'); hd ? hd.after(slot) : card.appendChild(slot); }
    if(NJ.parentNode !== slot) slot.appendChild(NJ);
    if(NJ.classList.contains('hide')) NJ.classList.remove('hide');
    try{ if(njh.textContent!=='Edit job') njh.textContent = 'Edit job'; }catch(e){}
  } finally { mute = 0; }
}
function closeCardEdit(cancel){
  const u = window.CARD_EDIT;
  window.CARD_EDIT = '';
  parkForm();
  if(NJ) NJ.classList.add('hide');
  document.querySelectorAll('.jc.cardediting').forEach(c => c.classList.remove('cardediting'));
  if(cancel){ try{ cancelEdit(); }catch(e){} }
  try{ show('driver'); }catch(e){}
  if(u){ try{ EXP.add(u); renderQuiet(); }catch(e){} }
}

function armCardEdit(){
  if(typeof editJob!=='function' || editJob._card) return;
  const _edit = editJob;
  const wrapped = function(u){
    const onDriver = $('driver') && !$('driver').classList.contains('hide') && !window.CAL_POP;
    if(!onDriver){ window.CARD_EDIT=''; parkForm(); return _edit.apply(this, arguments); }
    const sy = scrollY;
    const anchorEl = cardByUid(u);
    const anchorTop = anchorEl ? anchorEl.getBoundingClientRect().top : null;
    window._cardEditArm = 1;
    const _show = show;
    const _scrollTo = window.scrollTo;
    show = function(s){ if(s==='newjob') return; return _show.apply(this, arguments); };
    window.scrollTo = function(){};
    try{ _edit.apply(this, arguments); }
    finally { show = _show; window.scrollTo = _scrollTo; window._cardEditArm = 0; }
    window.CARD_EDIT = u;
    try{ EXP.add(u); }catch(e){}
    try{ if($('driver').classList.contains('hide')) _show('driver'); }catch(e){}
    remountCardEdit();
    const keepTop = () => {
      const c = cardByUid(u); if(!c || anchorTop==null) return;
      const d = c.getBoundingClientRect().top - anchorTop;
      if(Math.abs(d)>1) (window.dsOwnScroll|| (f=>f()))(()=>scrollBy(0, d));
    };
    keepTop();
    requestAnimationFrame(()=>{ keepTop(); try{ window.dsStayArm && dsStayArm(cardByUid(u)); }catch(e){} });
  };
  wrapped._card = 1;
  editJob = wrapped; window.editJob = wrapped;

  if(typeof cancelEdit==='function' && !cancelEdit._card){
    const _c = cancelEdit;
    const c = function(){ const was = window.CARD_EDIT; const r = _c.apply(this, arguments); if(was){ window.CARD_EDIT=''; parkForm(); if(NJ) NJ.classList.add('hide'); document.querySelectorAll('.jc.cardediting').forEach(x=>x.classList.remove('cardediting')); try{ show('driver'); EXP.add(was); renderQuiet(); }catch(e){} } return r; };
    c._card = 1; cancelEdit = c; window.cancelEdit = c;
  }
  if(typeof saveJob==='function' && !saveJob._card){
    const _s = saveJob;
    const s = async function(){
      const was = window.CARD_EDIT;
      const r = await _s.apply(this, arguments);
      if(was){
        try{ show('driver'); }catch(e){}
        try{ EXP.add(was); }catch(e){}
        remountCardEdit();
      }
      return r;
    };
    s._card = 1; saveJob = s; window.saveJob = s;
  }
  if(typeof show==='function' && !show._card){
    const _sh = show;
    const sh = function(s){
      if(window.CARD_EDIT && s==='newjob'){ closeCardEdit(1); }
      if(window.CARD_EDIT && s!=='driver' && s!=='up' && s!=='find'){ parkForm(); if(NJ) NJ.classList.add('hide'); }
      const r = _sh.apply(this, arguments);
      if(window.CARD_EDIT && (s==='driver'||s==='up'||s==='find')) remountCardEdit();
      return r;
    };
    sh._card = 1; show = sh; window.show = sh;
  }
  if(typeof dcSet==='function' && !dcSet._card){
    const _d = dcSet;
    const d = function(h){ parkForm(); const r = _d.apply(this, arguments); if(window.CARD_EDIT) remountCardEdit(); decorateAll(); return r; };
    d._card = 1; dcSet = d; window.dcSet = d;
  }
}

function boot(){
  if(!window._iedTapAt){
    window._iedTapAt = 0;
    document.addEventListener('pointerdown', e => { if(e.target && e.target.closest && e.target.closest('.ied,.iedbox')) window._iedTapAt = Date.now(); }, true);
  }
  if(typeof tog==='function' && !tog._ied){
    const _t = tog;
    const t = function(u){
      if(Date.now() - (window._iedTapAt||0) < 700) return;
      const e = window.event, n = e && e.target;
      if(n && n.closest && n.closest('.ied,.iedbox,.cardedit')) return;
      return _t.apply(this, arguments);
    };
    t._ied = 1; tog = t; window.tog = t;
  }
  armCardEdit();
  decorateAll();
  const box = $('dcards');
  if(box && !box._ied){
    box._ied = 1;
    let tick = 0;
    new MutationObserver(()=>{
      if(mute || tick) return;
      tick = 1;
      requestAnimationFrame(()=>{ tick = 0; if(mute) return; armCardEdit(); decorateAll(); if(window.CARD_EDIT) remountCardEdit(); });
    }).observe(box, {childList:true, subtree:true});
  }
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
setTimeout(boot, 400);
setTimeout(boot, 1600);
})();
