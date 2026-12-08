/* Crumble pitch: kitchen board (staff only), live from the server via SSE */
(function () {
  const { gsap } = window;
  const D = window.CRUMBLE;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const COLS = [
    { s: 'new', t: 'New', next: 'baking', btn: 'Start baking' },
    { s: 'baking', t: 'Baking', next: 'packed', btn: 'Mark packed' },
    { s: 'packed', t: 'Packed', next: 'dispatched', btn: 'Dispatch' },
    { s: 'dispatched', t: 'Dispatched', next: null },
  ];
  const MODE = { local: 'Local', pickup: 'Pickup', nationwide: 'Nationwide' };
  const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.floor(m / 60) + ' h ' + (m % 60) + ' m ago'; };
  const isToday = t => new Date(t).toDateString() === new Date().toDateString();
  let known = null;
  const freshUntil = {};

  /* ---------- page arrival + back links (box flaps) ---------- */
  const flapClose = () => gsap.timeline().set('#flaps', { pointerEvents: 'auto' })
    .to('.flap', { scaleX: 1, duration: .55, ease: 'power3.inOut' })
    .fromTo('.flap-badge', { scale: 0, rotation: -40 }, { scale: 1, rotation: 0, duration: .5, ease: 'back.out(2.2)' }, '-=.15');
  const flapOpen = () => gsap.timeline().to('.flap-badge', { scale: 0, duration: .3, ease: 'back.in(2)' })
    .to('.flap', { scaleX: 0, duration: .6, ease: 'power3.inOut' }, '-=.05').set('#flaps', { pointerEvents: 'none' });
  if (sessionStorage.getItem('crumble_flap')) {
    sessionStorage.removeItem('crumble_flap');
    gsap.set('.flap', { scaleX: 1 }); gsap.set('.flap-badge', { scale: 1 });
    flapOpen();
  }
  $$('[data-back]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); sessionStorage.setItem('crumble_flap', '1');
    flapClose().add(() => (location.href = a.getAttribute('href')), '+=.15');
  }));

  /* ---------- header bits ---------- */
  function tick() {
    const d = new Date(), h = d.getHours();
    $('#clock').textContent = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + ' · ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    $('#hello').textContent = `Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}, kitchen.`;
    $$('[data-ago]').forEach(el => (el.textContent = ago(+el.dataset.ago)));
  }

  /* ---------- render ---------- */
  function card(o, col) {
    const btn = col.next ? (o.mode === 'pickup' && col.s === 'packed' ? 'Handed over' : col.btn) : null;
    return `<article class="kb-card" data-code="${o.code}">
      <div class="kc-row"><span class="kc-code">${o.code}</span><span class="kc-ago" data-ago="${o.created}">${ago(o.created)}</span></div>
      <div class="kc-name">${esc(o.name)}</div>
      <div><span class="kc-badge ${o.mode}">${MODE[o.mode]}</span>${o.gift ? '<span class="kc-badge gift">Gift</span>' : ''}<span class="kc-when">${esc(o.when)}</span></div>
      <div class="kc-cookies">${o.items.map(id => `<img src="assets/cut/${id}.webp" alt="${D.byId[id].name}" title="${D.byId[id].name}">`).join('')}</div>
      ${o.card ? `<div class="kc-msg">${esc(o.card)} card${o.msg ? ': “' + esc(o.msg) + '”' : ''}</div>` : ''}
      <div class="kc-foot"><span><b>${fmtRs(o.total)}</b> · ${o.pay}</span>
        ${btn ? `<button class="kc-btn" data-move="${o.code}" data-to="${col.next}">${btn} →</button>` : '<span class="kc-btn ghost">Done ✓</span>'}</div>
    </article>`;
  }

  function render(list) {
    const before = new Map($$('.kb-card').map(c => [c.dataset.code, c.getBoundingClientRect()]));
    const sorted = [...list].sort((a, b) => b.created - a.created);

    $('#board').innerHTML = COLS.map(col => {
      const os = sorted.filter(o => o.status === col.s);
      return `<div class="kb-col" data-s="${col.s}"><div class="kb-col-head"><b>${col.t}</b><span>${os.length}</span></div>
        <div class="kb-cards">${os.map(o => card(o, col)).join('')}</div></div>`;
    }).join('');

    // FLIP: moved cards glide; brand-new cards drop in
    const fresh = [];
    $$('.kb-card').forEach(c => {
      const was = before.get(c.dataset.code);
      if (was) {
        const now = c.getBoundingClientRect();
        const dx = was.left - now.left, dy = was.top - now.top;
        if (dx || dy) gsap.from(c, { x: dx, y: dy, duration: .7, ease: 'expo.out', clearProps: 'transform' });
      } else if (known && !known.has(c.dataset.code)) fresh.push(c);
    });
    $$('.kb-card').forEach(c => { if (freshUntil[c.dataset.code] > Date.now()) c.classList.add('fresh'); });
    fresh.forEach(c => {
      freshUntil[c.dataset.code] = Date.now() + 8000;
      c.classList.add('fresh');
      gsap.from(c, { y: -60, scale: .8, opacity: 0, duration: .9, ease: 'back.out(1.6)' });
      setTimeout(() => $$(`.kb-card[data-code="${c.dataset.code}"]`).forEach(x => x.classList.remove('fresh')), 8000);
      const o = list.find(x => x.code === c.dataset.code);
      toast(o);
    });
    if (!known) gsap.from('.kb-card', { y: 30, opacity: 0, stagger: .04, duration: .6, ease: 'power3.out' });
    known = new Set(list.map(o => o.code));

    stats(list); bake(list);
  }

  function stats(list) {
    const today = list.filter(o => isToday(o.created));
    const open = list.filter(o => o.status !== 'dispatched');
    const toBake = list.filter(o => o.status === 'new' || o.status === 'baking').reduce((n, o) => n + o.items.length, 0);
    const rev = today.reduce((n, o) => n + o.total, 0);
    const nw = today.filter(o => o.mode === 'nationwide').length;
    $('#stats').innerHTML = `
      <div class="kb-stat"><small>Orders today</small><b data-n="${today.length}">${today.length}</b><span>${open.length} still open</span></div>
      <div class="kb-stat"><small>Cookies to bake</small><b data-n="${toBake}">${toBake}</b><span>New + baking</span></div>
      <div class="kb-stat"><small>Nationwide / Local</small><b>${nw} / ${today.length - nw}</b><span>Local includes pickup</span></div>
      <div class="kb-stat hl"><small>Revenue today</small><b>${fmtRs(rev)}</b><span>Avg ${fmtRs(today.length ? Math.round(rev / today.length) : 0)} per order</span></div>`;
  }

  function bake(list) {
    const counts = {};
    list.filter(o => o.status === 'new' || o.status === 'baking').forEach(o => o.items.forEach(id => (counts[id] = (counts[id] || 0) + 1)));
    const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const max = rows.length ? rows[0][1] : 1, total = rows.reduce((n, r) => n + r[1], 0);
    $('#bakeTotal').textContent = total + ' cookies';
    $('#bakeList').innerHTML = rows.length ? rows.map(([id, n]) => `
      <div class="bl-row"><img src="assets/cut/${id}.webp" alt=""><div><small>${D.byId[id].name}</small><div class="bl-bar"><i style="width:${n / max * 100}%"></i></div></div><b>${n}</b></div>`).join('')
      : '<div class="bl-empty">Nothing waiting. Ovens can rest. ☕</div>';
    gsap.from('.bl-bar i', { width: 0, duration: .8, ease: 'expo.out', stagger: .03 });
  }

  function toast(o) {
    if (!o) return;
    const t = $('#toast');
    t.innerHTML = `<img src="assets/cut/${o.items[0]}.webp" alt=""><div><b>New order ${o.code}</b>${esc(o.name)} · Box of ${o.size} · ${MODE[o.mode]}</div>`;
    gsap.timeline().fromTo(t, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: .5, ease: 'back.out(1.7)' })
      .fromTo('#toast img', { rotation: -180, scale: 0 }, { rotation: 0, scale: 1, duration: .6, ease: 'back.out(2)' }, '<.1')
      .to(t, { opacity: 0, y: 20, duration: .4, delay: 4 });
  }

  /* ---------- data ---------- */
  let list = [], es = null, booted = false;
  const offlineBar = () => $('#offline');
  async function load() {
    try { list = await CrumbleAPI.orders(); render(list); if (offlineBar()) offlineBar().hidden = true; }
    catch (e) { if (e.status === 401) return lock(); offline(); }
  }
  function offline() {
    if (!offlineBar()) $('.kb-hello').insertAdjacentHTML('afterend', '<div class="kb-offline" id="offline">Lost connection to the server. Retrying…</div>');
    offlineBar().hidden = false;
  }
  async function act(fn) {
    try { await fn(); await load(); }
    catch (e) { if (e.status === 401) return lock(); if (e.status === 409) return load(); offline(); }
  }

  /* ---------- PIN lock ---------- */
  const pinBox = $('#pin'), digits = $$('#pin input');
  function lock() {
    if (es) es.close();
    es = null; known = null;
    $('#lock').hidden = false; digits.forEach(d => (d.value = '')); $('#pinMsg').textContent = '';
    gsap.fromTo('.kb-lock-card', { y: 40, scale: .94, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: .6, ease: 'back.out(1.6)' });
    setTimeout(() => digits[0].focus(), 50);
  }
  function unlock() {
    gsap.to('#lock', { yPercent: -100, duration: .7, ease: 'expo.inOut', onComplete: () => { $('#lock').hidden = true; gsap.set('#lock', { yPercent: 0 }); } });
    start();
  }
  function start() {
    load();
    es = CrumbleAPI.live(load, lock);
    if (!booted) { booted = true; tick(); setInterval(tick, 30000); setInterval(load, 60000); }
  }
  pinBox.addEventListener('input', e => {
    // spread typed or pasted digits across the boxes
    const i = digits.indexOf(e.target), got = e.target.value.replace(/\D/g, '').split('');
    e.target.value = '';
    got.slice(0, 4 - i).forEach((d, k) => (digits[i + k].value = d));
    pinBox.classList.toggle('bad', false); $('#pinMsg').textContent = '';
    const nextEmpty = digits.find(d => !d.value); if (nextEmpty) nextEmpty.focus();
    if (digits.every(d => d.value)) submitPin();
  });
  pinBox.addEventListener('keydown', e => {
    const i = digits.indexOf(e.target);
    if (e.key === 'Backspace' && !e.target.value && i > 0) digits[i - 1].focus();
  });
  async function submitPin() {
    try { await CrumbleAPI.login(digits.map(d => d.value).join('')); unlock(); }
    catch (e) {
      pinBox.classList.add('bad');
      $('#pinMsg').textContent = e.status ? e.message : 'Cannot reach the server';
      gsap.fromTo(pinBox, { x: -10 }, { x: 0, duration: .6, ease: 'elastic.out(1,.25)' });
      digits.forEach(d => (d.value = '')); digits[0].focus();
    }
  }
  $('#lockForm').addEventListener('submit', e => e.preventDefault());

  /* ---------- actions ---------- */
  document.addEventListener('click', e => {
    const mv = e.target.closest('[data-move]');
    if (mv) { mv.disabled = true; act(() => CrumbleAPI.setStatus(mv.dataset.move, mv.dataset.to)); }
    if (e.target.closest('#resetDemo')) { known = null; act(() => CrumbleAPI.resetDemo()); }
    if (e.target.closest('#lockBtn')) CrumbleAPI.logout().finally(lock);
  });

  CrumbleAPI.me().then(r => (r.staff ? start() : lock())).catch(() => { lock(); $('#pinMsg').textContent = 'Cannot reach the server'; });
})();
